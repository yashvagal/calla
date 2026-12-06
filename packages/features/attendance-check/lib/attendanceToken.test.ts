import { describe, expect, it } from "vitest";
import { attendanceToken, isValidAttendanceToken } from "./attendanceToken";

const SECRET = "test-secret";

describe("attendanceToken", () => {
  it("accepts the token made for the same booking", () => {
    const token = attendanceToken("uid-1", SECRET);
    expect(isValidAttendanceToken("uid-1", token, SECRET)).toBe(true);
  });

  it("rejects a token for another booking, a changed token, or none", () => {
    const token = attendanceToken("uid-1", SECRET);
    expect(isValidAttendanceToken("uid-2", token, SECRET)).toBe(false);
    expect(isValidAttendanceToken("uid-1", `${token.slice(0, -1)}x`, SECRET)).toBe(false);
    expect(isValidAttendanceToken("uid-1", null, SECRET)).toBe(false);
    expect(isValidAttendanceToken("uid-1", "short", SECRET)).toBe(false);
  });

  it("fails closed without a secret", () => {
    expect(isValidAttendanceToken("uid-1", "anything", undefined)).toBe(false);
    expect(() => attendanceToken("uid-1", "")).toThrow();
  });
});
