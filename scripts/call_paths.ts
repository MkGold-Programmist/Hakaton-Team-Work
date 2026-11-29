// Call paths compared between TypeScript and Python. Keep in sync with CALL_PATHS in check_parity.py.
export const CALL_PATHS: [string, string[]][] = [
  ["bank_security", ["hangup"]],
  ["bank_security", ["verify", "app", "hangup"]],
  ["bank_security", ["panic", "code", "install"]],
  ["relative_police", ["son", "visit", "later"]],
  ["sim_operator", ["ok", "code", "realize"]],
];
