export type Step = [who: 'A' | 'B', sql: string, note: string, data: string];
export interface Simulation { name: string; start: string; steps: Step[]; lesson: string }

export const simulations: Simulation[] = [
  { name: 'Flash sale: lost update', start: 'stock = 1, sold = 0', lesson: 'The app decided from a stale read. Two buyers got one item.', steps: [
    ['A', 'BEGIN; SELECT qty FROM stock;', 'A sees 1.', 'stock = 1, sold = 0'],
    ['B', 'BEGIN; SELECT qty FROM stock;', 'B also sees 1.', 'stock = 1, sold = 0'],
    ['A', 'UPDATE stock SET qty = 0; COMMIT;', 'A writes the value it computed.', 'stock = 0, sold = 1'],
    ['B', 'UPDATE stock SET qty = 0; COMMIT;', 'B overwrites with its own stale result.', 'stock = 0, sold = 2'],
  ] },
  { name: 'Flash sale: fixed', start: 'stock = 1, sold = 0', lesson: 'Put the condition and the change in one statement, then check the row count.', steps: [
    ['A', 'BEGIN; UPDATE stock SET qty = qty - 1 WHERE qty >= 1;', 'One row updated and locked. Not yet committed.', 'committed stock = 1, sold = 0'],
    ['B', 'BEGIN; UPDATE stock SET qty = qty - 1 WHERE qty >= 1;', 'B waits for the row lock.', 'committed stock = 1, sold = 0'],
    ['A', 'COMMIT;', 'B wakes and rechecks the new row version.', 'stock = 0, sold = 1'],
    ['B', '-- 0 rows updated\nROLLBACK;', 'B reports sold out.', 'stock = 0, sold = 1'],
  ] },
  { name: 'On-call doctors: write skew', start: 'on call: Ana, Ben (Repeatable Read)', lesson: 'They changed different rows, so snapshot isolation saw no conflict. Serializable would reject one transaction.', steps: [
    ['A', 'BEGIN ISOLATION LEVEL REPEATABLE READ;\nSELECT count(*) FROM doctor WHERE on_call;', 'Ana sees 2, so leaving looks safe.', 'on call: Ana, Ben'],
    ['B', 'BEGIN ISOLATION LEVEL REPEATABLE READ;\nSELECT count(*) FROM doctor WHERE on_call;', 'Ben sees 2 as well.', 'on call: Ana, Ben'],
    ['A', "UPDATE doctor SET on_call = false WHERE name = 'Ana'; COMMIT;", 'Ana leaves.', 'on call: Ben'],
    ['B', "UPDATE doctor SET on_call = false WHERE name = 'Ben'; COMMIT;", 'Ben leaves too. The rule is broken.', 'on call: nobody'],
  ] },
  { name: 'Transfers: deadlock', start: 'account 1 and 2 unlocked', lesson: 'Lock rows in the same order everywhere, and retry the victim.', steps: [
    ['A', 'BEGIN; UPDATE account SET bal = bal - 5 WHERE id = 1;', 'A locks row 1.', '1: locked by A, 2: free'],
    ['B', 'BEGIN; UPDATE account SET bal = bal - 5 WHERE id = 2;', 'B locks row 2.', '1: locked by A, 2: locked by B'],
    ['A', 'UPDATE account SET bal = bal + 5 WHERE id = 2;', 'A waits for B.', 'A waits for B'],
    ['B', 'UPDATE account SET bal = bal + 5 WHERE id = 1;', 'A cycle forms. PostgreSQL detects it and aborts one; here, B.', 'B aborted (40P01), A continues'],
    ['A', 'COMMIT;', 'A finishes. B should retry from BEGIN.', 'A committed, locks released'],
  ] },
];
