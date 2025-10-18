import "dotenv/config";
import express from "express";
import { Pool } from "pg";
import * as anchor from "@coral-xyz/anchor";
import { Connection, PublicKey, Keypair } from "@solana/web3.js";
import { SimpleListingProgram } from "./target/types/simple_listing_program";
import { Program } from "@coral-xyz/anchor";
import * as fs from "fs";

const RPC_URL = process.env.RPC_URL!;
const PROGRAM_ID = new PublicKey(process.env.PROGRAM_ID!);
const PORT = Number(process.env.PORT || 3001);

const pool = new Pool({
    host: process.env.PGHOST,
    port: Number(process.env.PGPORT || 5432),
    database: process.env.PGDATABASE,
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    max: 10,
});

function loadKeypair(p: string) {
    const kp = JSON.parse(fs.readFileSync(p, "utf-8"));
    return Keypair.fromSecretKey(Uint8Array.from(kp));
}

function program() {
    console.log("creating provider", { rpc_url: RPC_URL });
    const connection = new Connection(RPC_URL, "confirmed");
    const keypath = process.env.WALLET_PATH;
    const wallet = new anchor.Wallet(loadKeypair(keypath));

    const provider = new anchor.AnchorProvider(connection, wallet, { commitment: "confirmed" });
    anchor.setProvider(provider);
    return anchor.workspace.simpleListingProgram as Program<SimpleListingProgram>;
}

const app = express();
app.use(express.json());

app.get("/health", async (_req, res) => {
    console.log("health check hit");
    try {
        const r = await pool.query("SELECT 1");
        console.log("health db ok", { rows: r.rowCount });
        res.json({ ok: true });
    } catch (e: any) {
        console.error("health db error", { error: e.message });
        res.status(500).json({ ok: false, error: e.message });
    }
});

app.get("/events", async (req, res) => {
    console.log("events list hit", { query: req.query });
    try {
        const limit = Math.min(Number(req.query.limit || 50), 200);
        const cursor = req.query.cursor ? Number(req.query.cursor) : null;
        const params: any[] = [PROGRAM_ID.toBase58()];
        const where: string[] = ["program_id = $1"];
        if (cursor) {
            where.push(`id < $${params.length + 1}`);
            params.push(cursor);
        }
        const sql = `
      SELECT id, slot, program_id, authority, listing, price, name, inserted_at, raw
      FROM listing_created_events
      WHERE ${where.join(" AND ")}
      ORDER BY id DESC
      LIMIT $${params.length + 1}
    `;
        params.push(limit);
        console.log("events list query", { sql: sql.replace(/\s+/g, " ").trim(), params });
        const { rows } = await pool.query(sql, params);
        const nextCursor = rows.length > 0 ? rows[rows.length - 1].id : null;
        console.log("events list result", { count: rows.length, nextCursor });
        res.json({ items: rows, nextCursor });
    } catch (e: any) {
        console.error("events list error", { error: e.message });
        res.status(500).json({ error: e.message });
    }
});

let listenerId: number | null = null;

async function startListener() {
    console.log("starting listener");
    const prog = program();
    console.log("adding event listener", { event: "listingCreated" });
    listenerId = prog.addEventListener("listingCreated", async (evt, slot) => {
        console.log("event received", {
            event: "listingCreated",
            slot,
            authority: (evt as any).authority?.toBase58?.() ?? String((evt as any).authority),
            listing: (evt as any).listing?.toBase58?.() ?? String((evt as any).listing),
            price: Number((evt as any).price),
            name: String((evt as any).name),
        });
        const client = await pool.connect();
        try {
            const q = `
            INSERT INTO listing_created_events (slot, program_id, authority, listing, price, name, raw)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            ON CONFLICT (slot, program_id, authority, listing, price, name) DO NOTHING
            `;
            const vals = [
                slot,
                prog.programId.toBase58(),
                (evt as any).authority.toBase58?.() ?? String((evt as any).authority),
                (evt as any).listing.toBase58?.() ?? String((evt as any).listing),
                Number((evt as any).price),
                String((evt as any).name),
                JSON.stringify({ slot, evt }),
            ];
            console.log("db insert", { q: q.replace(/\s+/g, " ").trim(), vals_preview: { slot: vals[0], program_id: vals[1], authority: vals[2], listing: vals[3], price: vals[4], name: vals[5] } });
            const r = await client.query(q, vals);
            console.log("db insert result", { rowCount: r.rowCount });
        } catch (e: any) {
            console.error("db insert error", { error: e.message });
        } finally {
            client.release();
        }
    });

    console.log("listener started", { listenerId });
}

async function main() {
    console.log("booting service", {
        program_id: PROGRAM_ID.toBase58(),
        rpc_url: RPC_URL,
        db: { host: process.env.PGHOST, port: process.env.PGPORT, db: process.env.PGDATABASE, user: process.env.PGUSER },
        port: PORT,
    });
    await pool.query("SELECT 1");
    console.log("db connected");
    app.listen(PORT, () => {
        console.log(`api listening on :${PORT}`);
    });
    await startListener();
    const shutdown = async () => {
        console.log("shutdown requested");
        await pool.end();
        console.log("db pool closed");
        process.exit(0);
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
}

main().catch((e) => {
    console.error("fatal", { error: e.message });
    process.exit(1);
});
