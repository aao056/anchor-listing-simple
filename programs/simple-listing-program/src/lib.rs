use anchor_lang::prelude::*;

declare_id!("3gFmHPbUHK7QNJpiM7bVwqReWHpkBnKfFa9mHdZEJ5Q9");

const NAME_MAX_LEN: usize = 64;

#[program]
pub mod simple_listing_program {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>) -> Result<()> {
        msg!("Greetings from: {:?}", ctx.program_id);
        Ok(())
    }

    pub fn create_listing(ctx: Context<CreateListing>, name: String, price: u64) -> Result<()> {
        require!(name.len() <= NAME_MAX_LEN, ListingError::NameTooLong);

        let listing = &mut ctx.accounts.listing;
        listing.authority = ctx.accounts.authority.key();
        listing.price = price;
        listing.name = name.clone();

        emit!(ListingCreated {
            authority: listing.authority,
            listing: listing.key(),
            price,
            name,
        });

        Ok(())
    }
}

#[derive(Accounts)]
pub struct Initialize {}

#[derive(Accounts)]
#[instruction(name: String, price: u64)]
pub struct CreateListing<'info> {
    #[account(
        init,
        payer = authority,
        space = Listing::SPACE,
        seeds = [b"listing", authority.key().as_ref(), name.as_bytes()],
        bump
    )]
    pub listing: Account<'info, Listing>,

    #[account(mut)]
    pub authority: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[account]
pub struct Listing {
    pub authority: Pubkey,
    pub price: u64,
    pub name: String,
}

impl Listing {
    // Anchor account discriminator: 8
    // Pubkey: 32
    // u64: 8
    // String: 4 (len prefix) + NAME_MAX_LEN bytes
    // u8: 1
    pub const SPACE: usize = 8 + 32 + 8 + 4 + NAME_MAX_LEN + 1;
}

#[event]
pub struct ListingCreated {
    pub authority: Pubkey,
    pub listing: Pubkey,
    pub price: u64,
    pub name: String,
}

#[error_code]
pub enum ListingError {
    #[msg("Name too long")]
    NameTooLong,
}
