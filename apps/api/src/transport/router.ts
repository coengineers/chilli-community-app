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
  weekPostsInput,
  chilliInput,
  removePostInput,
  removePostOutput,
  chilliOutput,
  weekPostsOutput,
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
  weekPosts: protectedProcedure
    .input(weekPostsInput)
    .output(weekPostsOutput)
    .query(({ ctx, input }) => ctx.services.challenge.weekPosts(input.weekId)),
  chilli: protectedProcedure
    .input(chilliInput)
    .output(chilliOutput)
    .mutation(async ({ ctx, input }) => {
      try {
        return await ctx.services.challenge.chilli(input.postId, input.give);
      } catch (error) {
        throw challengeError(error);
      }
    }),
  removePost: protectedProcedure
    .input(removePostInput)
    .output(removePostOutput)
    .mutation(async ({ ctx, input }) => {
      try {
        return (await ctx.services.challenge.remove(input.postId)) as {
          removed: true;
        };
      } catch (error) {
        throw challengeError(error);
      }
    }),
});
/** Known refusals from the challenge keep their meaning; anything else is a plain failure. */
function challengeError(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (message === "NOT_A_MEMBER") return new TRPCError({ code: "FORBIDDEN" });
  if (message === "NOT_FOUND") return new TRPCError({ code: "NOT_FOUND" });
  if (message === "REFUSED") return new TRPCError({ code: "BAD_REQUEST" });
  return error;
}
export type AppRouter = typeof appRouter;
