import { z } from "zod";

/** The fields read from GitHub's `GET /repos/{owner}/{repo}/releases/latest` body. */
export const githubReleaseSchema = z.object({
  tag_name: z.string().min(1),
  html_url: z.url(),
  draft: z.boolean(),
  prerelease: z.boolean(),
});

export type GithubRelease = z.infer<typeof githubReleaseSchema>;
