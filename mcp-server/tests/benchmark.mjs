import { validation } from "../dist/validation.js";
const report = await validation({
  include_cases: process.argv.includes("--details"),
});
console.log(JSON.stringify(report, null, 2));
if (!report.matches_baseline) process.exitCode = 1;
