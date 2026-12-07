# Recorded Sefin Nacional answers

What the Sistema Nacional NFS-e API answers, one file per answer, replayed by
`tests/Support/RecordedSefinTransport.php`. The shapes are the API's (JSON with
the documents gzip + base64 inside); the error codes and their texts are the
published annexes' (Anexo VI v1.04.02 for the DPS, Anexo II for events).

The NFS-e and event XMLs are TEMPLATES: `{{DPS}}` is replaced by the signed DPS
of the test, `{{KEY}}` by the access key, and the result is signed by a
throwaway "Sefin" certificate (`SefinFixtures`), because the embedded DPS
carries the test's own signature.

| file | answer |
|---|---|
| `nfse-v101.xml` | an authorized NFS-e, v1.01 key (27 digits after the inscription) |
| `nfse-v102-representative.xml` | an authorized NFS-e with NT 009 v1.02's key (§2.17, series + alphanumeric code) and its `emitRepres` group (§2.18) |
| `event-cancel.xml` | a registered cancellation event (101101) |
| `dps-rejected.json` | `POST /nfse` 400, E0312 |
| `dps-already-issued.json` | `POST /nfse` 400, E0014 |
| `event-already-registered.json` | `POST /nfse/{chave}/eventos` 400, E0840 |
| `event-rejected.json` | `POST /nfse/{chave}/eventos` 400, E1831 |
| `not-found.json` | any `GET` 404 (only the status is read: a 404 means "Sefin holds none") |
| `unauthorized.json` | 401 |
