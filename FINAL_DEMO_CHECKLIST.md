# Final Demo Checklist

Use this checklist before presenting the system.

## Environment

- [ ] PostgreSQL is running.
- [ ] `backend/.env` exists locally and points to the correct database.
- [ ] Backend starts without errors.
- [ ] Frontend starts without errors.
- [ ] Browser cache is refreshed after a new build.

## Applicant

- [ ] Applicant account can be created from retirement signal list.
- [ ] Applicant can log in.
- [ ] Applicant fills stage 1 and clicks Next; draft saves.
- [ ] Applicant logs out and logs back in; draft is still present.
- [ ] Applicant uploads documents.
- [ ] Applicant submits final application.

## PMG

- [ ] PMG sees submitted application.
- [ ] PMG sees applicant uploaded documents.
- [ ] PMG generates Form 9B.
- [ ] Certifying officer signature pad works.
- [ ] PMG releases Form 9B to applicant.
- [ ] PMG cannot final-lock Form 9B until applicant approval.
- [ ] PMG final-locks Form 9B after applicant approval.

## PAG

- [ ] PMG sends case to PAG.
- [ ] PAG sees the case.
- [ ] PAG approves once.
- [ ] Re-clicking PAG approval does not create repeated approval.

## PIG

- [ ] PMG sends case to PIG.
- [ ] PIG sees the case.
- [ ] PIG approves once.
- [ ] PIG retirement ID workspace opens.
- [ ] PIG can edit ID details if applicant raises query.

## Certificate

- [ ] PMG sees certificate readiness.
- [ ] Certificate generation is unlocked only after prerequisites.
- [ ] Commander signature pad works.
- [ ] Rank, state, LGA, and unit dropdowns work.
- [ ] Certificate preview opens securely.
- [ ] PMG releases certificate to applicant.
- [ ] Applicant sees certificate review only, not already-approved Form 9B/ID again.
- [ ] Applicant can approve or query certificate.
- [ ] PMG can correct and re-release queried certificate.

## Final Completion

- [ ] PMG sends collection instruction.
- [ ] Case completion is blocked if readiness is incomplete.
- [ ] Case completes/archives when readiness is satisfied.
- [ ] Audit logs record major actions.
