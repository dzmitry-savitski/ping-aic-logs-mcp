export async function getCurrentTime(): Promise<string> {
  const now = new Date();

  return JSON.stringify({
    iso8601: now.toISOString(),
    unix: Math.floor(now.getTime() / 1000),
  });
}
