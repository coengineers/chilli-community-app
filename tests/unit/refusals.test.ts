import { describe, expect, it } from "vitest";
import { TRPCClientError } from "@trpc/client";
import {
  demoRefusalMessage,
  isDemoRefusal,
} from "../../apps/web/src/lib/refusals";

describe("member read-only refusal messages", () => {
  it("recognises the server's deliberate refusal through the tRPC wrapper", () => {
    const response = new Response(
      JSON.stringify({ error: demoRefusalMessage }),
      {
        status: 403,
        headers: { "X-Demo-Refused": "1" },
      },
    );
    const error = TRPCClientError.from(
      new Error("Unable to transform response"),
      {
        meta: { response },
      },
    );
    expect(isDemoRefusal(error)).toBe(true);
  });
  it("recognises a direct upload refusal without labelling other failures as demo restrictions", () => {
    expect(isDemoRefusal(new Error(demoRefusalMessage))).toBe(true);
    expect(isDemoRefusal(new Error("Network unavailable"))).toBe(false);
    expect(
      isDemoRefusal({
        meta: { response: new Response(null, { status: 401 }) },
      }),
    ).toBe(false);
    expect(
      isDemoRefusal({
        meta: { response: new Response(null, { status: 403 }) },
      }),
    ).toBe(false);
    expect(isDemoRefusal(null)).toBe(false);
  });
});
