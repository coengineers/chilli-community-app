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
  accessOutput,
  memberListOutput,
  founderWeeksOutput,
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
/** The week's content is for members only: a refusal keeps its meaning, anything else is a plain failure. */
const memberProcedure = t.procedure.use(async ({ next }) => {
  const result = await next();
  if (!result.ok && result.error.cause?.message === "NOT_A_MEMBER")
    throw new TRPCError({ code: "FORBIDDEN" });
  return result;
});
/** the founder’s area is for the founder only: anyone else is refused. */
const founderProcedure = t.procedure.use(async ({ next }) => {
  const result = await next();
  const why = !result.ok ? result.error.cause?.message : undefined;
  if (why === "NOT_FOUNDER") throw new TRPCError({ code: "FORBIDDEN" });
  if (why === "REFUSED") throw new TRPCError({ code: "BAD_REQUEST" });
  return result;
});
export const appRouter = t.router({
  founderWeeks: founderProcedure
    .output(founderWeeksOutput)
    .query(({ ctx }) => ctx.services.publishing.weeks()),
  founderMembers: founderProcedure
    .output(memberListOutput)
    .query(({ ctx }) => ctx.services.members.members()),
  access: protectedProcedure
    .output(accessOutput)
    .query(({ ctx }) => ctx.services.members.access()),
  profile: protectedProcedure
    .output(profileOutput)
    .query(({ ctx }) => ctx.services.account.get()),
  saveProfile: protectedProcedure
    .input(profileInput)
    .output(profileOutput)
    .mutation(({ ctx, input }) => ctx.services.account.save(input.displayName)),
  thisWeek: memberProcedure
    .output(thisWeekOutput)
    .query(({ ctx }) => ctx.services.weeks.thisWeek()),
  pastWeeks: memberProcedure
    .output(pastWeeksOutput)
    .query(({ ctx }) => ctx.services.weeks.pastWeeks()),
  week: memberProcedure
    .input(weekNumberInput)
    .output(thisWeekOutput)
    .query(({ ctx, input }) => ctx.services.weeks.week(input.number)),
  startPages: memberProcedure
    .output(startPagesOutput)
    .query(({ ctx }) => ctx.services.weeks.startPages()),
  startPage: memberProcedure
    .input(startPageInput)
    .output(startPageResult)
    .query(({ ctx, input }) => ctx.services.weeks.startPage(input.slug)),
  tick: memberProcedure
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
