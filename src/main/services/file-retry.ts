/**
 * Windows refuses changes to a file that is open for a moment (an antivirus
 * or the search indexer reading it, another write finishing): EPERM, EACCES or
 * EBUSY. Those pass within milliseconds, so try again a few times.
 */
export async function retryFileChange(change: () => Promise<void>): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await change()
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code
      if (attempt >= 6 || (code !== 'EPERM' && code !== 'EACCES' && code !== 'EBUSY')) throw err
      await new Promise((r) => setTimeout(r, 15 * 2 ** attempt))
    }
  }
}
