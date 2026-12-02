import { describe, expect, it } from "vitest";
import { invoiceStanding } from "./invoice-sheet";

describe("invoiceStanding", () => {
  it("cancelled wins", () => {
    expect(invoiceStanding({ status: "cancelled", paymentMethod: "bkash" })).toBe("cancelled");
  });
  it("cash on delivery is paid only once delivered", () => {
    expect(invoiceStanding({ status: "shipped", paymentMethod: "cod" })).toBe("cod");
    expect(invoiceStanding({ status: "delivered", paymentMethod: "cod" })).toBe("paid");
  });
  it("wallet orders are paid once settled", () => {
    expect(invoiceStanding({ status: "paid", paymentMethod: "bkash" })).toBe("paid");
    expect(invoiceStanding({ status: "pending_payment", paymentMethod: "nagad" })).toBe("due");
  });
});
