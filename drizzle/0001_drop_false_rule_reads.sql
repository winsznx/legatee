-- Until 31 Dec 2026 a run logged "Applied a known rule" for every rule it loaded, even when no case set that parameter.
-- No case in any of those runs set one, so none of those lines was true.
DELETE FROM "events" WHERE "kind" = 'memory' AND "name" = 'rejected_params' AND "event"->'data'->>'action' = 'read';
