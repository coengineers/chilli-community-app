import { spawn } from "node:child_process";
import { openCourse } from "./course-local.mjs";

const stack = await openCourse(process.argv[2] ?? "week-20");
try {
  const child = spawn(
    "pnpm",
    ["exec", "vitest", "run", "tests/unit/course-membership.test.ts"],
    {
      stdio: "inherit",
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        CHILLI_COURSE_SECURITY: "true",
        CHILLI_COURSE_PUBLIC: stack.publicKey,
        CHILLI_COURSE_DB: stack.localDatabaseKey,
      },
    },
  );
  const status = await new Promise((resolve, reject) => {
    child.on("exit", resolve);
    child.on("error", reject);
  });
  process.exitCode = status ?? 1;
} finally {
  await stack.close();
}
