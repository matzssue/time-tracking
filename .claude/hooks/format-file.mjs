import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

function readStdin() {
  return new Promise((resolve) => {
    let input = "";
    process.stdin.on("data", (chunk) => (input += chunk));
    process.stdin.on("end", () => resolve(input));
  });
}

function isInsideProject(absolutePath, projectDirectory) {
  const relativePath = path.relative(projectDirectory, absolutePath);
  return relativePath !== "" && !relativePath.startsWith("..") && !path.isAbsolute(relativePath);
}

const event = JSON.parse(await readStdin());
const filePath = event.tool_input?.file_path;
const projectDirectory = process.env.CLAUDE_PROJECT_DIR ?? event.cwd ?? process.cwd();
const prettierBin = path.join(projectDirectory, "node_modules", "prettier", "bin", "prettier.cjs");

if (typeof filePath === "string") {
  const absolutePath = path.resolve(projectDirectory, filePath);

  if (
    isInsideProject(absolutePath, projectDirectory) &&
    existsSync(absolutePath) &&
    existsSync(prettierBin)
  ) {
    try {
      execFileSync(process.execPath, [prettierBin, "--write", "--ignore-unknown", absolutePath], {
        cwd: projectDirectory,
        stdio: ["ignore", "ignore", "pipe"],
      });
    } catch (error) {
      process.stderr.write(
        `Prettier could not format ${filePath}: ${error.stderr ?? error.message}\n`,
      );
      process.exit(1);
    }
  }
}
