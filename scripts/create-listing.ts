import "dotenv/config";
import * as fs from "fs";
import * as path from "path";
import * as anchor from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { Program } from "@coral-xyz/anchor";
import { SimpleListingProgram } from "../target/types/simple_listing_program";

const RPC_URL = process.env.RPC_URL!;
const PROGRAM_ID = new PublicKey(process.env.PROGRAM_ID!);

function loadKeypair(p: string) {
    const kp = JSON.parse(fs.readFileSync(p, "utf-8"));
    return Keypair.fromSecretKey(Uint8Array.from(kp));
}

async function main() {
    const nameArg = process.argv[2] || `test-${Date.now()}`;
    const priceArg = process.argv[3] ? Number(process.argv[3]) : 1;

    const keypath = process.env.WALLET_PATH
    const payer = loadKeypair(keypath);

    const connection = new Connection(RPC_URL, "confirmed");
    const wallet = new anchor.Wallet(payer);
    const provider = new anchor.AnchorProvider(connection, wallet, { commitment: "confirmed" });
    anchor.setProvider(provider);

    const program = anchor.workspace.simpleListingProgram as Program<SimpleListingProgram>;

    const [listingPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("listing"), payer.publicKey.toBuffer(), Buffer.from(nameArg)],
        PROGRAM_ID
    );

    const sig = await program.methods
        .createListing(nameArg, new anchor.BN(priceArg))
        .accounts({
            authority: payer.publicKey,
        })
        .rpc();

    console.log(JSON.stringify({ tx: sig, listingPda: listingPda.toBase58(), name: nameArg, price: priceArg }));
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
