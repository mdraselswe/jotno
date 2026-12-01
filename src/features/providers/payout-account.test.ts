import { describe, expect, it } from "vitest";
import {
  maskedPayoutAccount,
  payoutAccountChanged,
  payoutAccountLine,
  payoutAccountSchema,
  readPayoutAccount,
} from "./payout-account";

describe("payout account", () => {
  it("normalises a wallet number and rejects a non-mobile one", () => {
    const ok = payoutAccountSchema.safeParse({ method: "bkash", number: "+880 1712-345678" });
    expect(ok.success && ok.data).toEqual({ method: "bkash", number: "01712345678" });
    expect(payoutAccountSchema.safeParse({ method: "nagad", number: "0212345678" }).success).toBe(false);
  });

  it("needs every bank field and a digits-only account number", () => {
    const bank = {
      method: "bank",
      bankName: "Dutch-Bangla Bank",
      accountName: "Dr. Rahim",
      accountNumber: "১২৩-৪৫৬ 7890",
      branch: "Dhanmondi",
    };
    const ok = payoutAccountSchema.safeParse(bank);
    expect(ok.success && ok.data.method === "bank" && ok.data.accountNumber).toBe("1234567890");
    expect(payoutAccountSchema.safeParse({ ...bank, branch: " " }).success).toBe(false);
    expect(payoutAccountSchema.safeParse({ ...bank, accountNumber: "12ab" }).success).toBe(false);
  });

  it("reads a stored value, or null when it is not an account", () => {
    expect(readPayoutAccount({ method: "nagad", number: "01812345678" })).toEqual({
      method: "nagad",
      number: "01812345678",
    });
    expect(readPayoutAccount(null)).toBeNull();
    expect(readPayoutAccount({ method: "paypal" })).toBeNull();
  });

  it("puts the account on one line for copying", () => {
    expect(payoutAccountLine({ method: "bkash", number: "01712345678" })).toBe("01712345678");
    expect(
      payoutAccountLine({
        method: "bank",
        bankName: "B",
        accountName: "N",
        accountNumber: "123456",
        branch: "X",
      }),
    ).toBe("B · N · 123456 · X");
  });
});

describe("payout account change notice", () => {
  const bkash = { method: "bkash", number: "01712345678" } as const;
  const bank = {
    method: "bank",
    bankName: "City Bank",
    accountName: "Dr Nusrat",
    accountNumber: "1234567890",
    branch: "Gulshan",
  } as const;

  it("shows only the last 4 digits", () => {
    expect(maskedPayoutAccount(bkash)).toBe("bKash ••5678");
    expect(maskedPayoutAccount({ method: "nagad", number: "01812349999" })).toBe("Nagad ••9999");
    expect(maskedPayoutAccount(bank)).toBe("Bank (City Bank) ••7890");
    expect(maskedPayoutAccount(bank)).not.toContain("123456");
  });

  it("counts a first account and any different account as a change", () => {
    expect(payoutAccountChanged(null, bkash)).toBe(true);
    expect(payoutAccountChanged(bkash, { method: "bkash", number: "01712345679" })).toBe(true);
    expect(payoutAccountChanged(bkash, { method: "nagad", number: "01712345678" })).toBe(true);
    expect(payoutAccountChanged(bank, { ...bank, branch: "Banani" })).toBe(true);
  });

  it("does not count saving the same account again", () => {
    expect(payoutAccountChanged(bkash, { ...bkash })).toBe(false);
    expect(payoutAccountChanged(bank, { ...bank })).toBe(false);
  });
});
