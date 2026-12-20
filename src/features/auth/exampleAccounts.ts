export const exampleAccounts = ["buyer", "s-inegol-ambalaj"] as const;

export function isExampleAccount(account: string) {
  return exampleAccounts.some(id => id === account);
}
