import { runApiBaseline } from "./cli.js";

process.exitCode = runApiBaseline(process.argv.slice(2), process.cwd(), process.stderr);
