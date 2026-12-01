import { initTRPC, TRPCError } from "@trpc/server";
import {
  profileInput,
  profileOutput,
  thisWeekOutput,
  startPagesOutput,
  startPageInput,
  startPageResult,
  pastWeeksOutput,
  weekNumberInput,
  tickInput,
  tickOutput,
} from "../../../../packages/contracts/src";
import type { Services } from "../composition";
const t = initTRPC.context<{ services: Services }>().create({
  errorFormatter({ shape, error }) {
    return {
      ...shape,
      message:
        error.code === "BAD_REQUEST"
          ? "Check the information and try again."
          : "We could not complete that request. Please try again.",
      data: { code: shape.data.code, httpStatus: shape.data.httpStatus },
    };
  },
});
const protectedProcedure = t.procedure.use(async ({ next }) => {
  try {
    return await next();
  } catch {
    throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  }
});
export const appRouter = t.router({
  profile: protectedProcedure
    .output(profileOutput)
    .query(({ ctx }) => ctx.services.account.get()),
  saveProfile: protectedProcedure
    .input(profileInput)
    .output(profileOutput)
    .mutation(({ ctx, input }) => ctx.services.account.save(input.displayName)),
  thisWeek: protectedProcedure
    .output(thisWeekOutput)
    .query(({ ctx }) => ctx.services.weeks.thisWeek()),
  pastWeeks: protectedProcedure
    .output(pastWeeksOutput)
    .query(({ ctx }) => ctx.services.weeks.pastWeeks()),
  week: protectedProcedure
    .input(weekNumberInput)
    .output(thisWeekOutput)
    .query(({ ctx, input }) => ctx.services.weeks.week(input.number)),
  startPages: protectedProcedure
    .output(startPagesOutput)
    .query(({ ctx }) => ctx.services.weeks.startPages()),
  startPage: protectedProcedure
    .input(startPageInput)
    .output(startPageResult)
    .query(({ ctx, input }) => ctx.services.weeks.startPage(input.slug)),
  tick: protectedProcedure
    .input(tickInput)
    .output(tickOutput)
    .mutation(({ ctx, input }) =>
      ctx.services.weeks.tick(input.weekId, input.thing, input.done),
    ),
});
export type AppRouter = typeof appRouter;
