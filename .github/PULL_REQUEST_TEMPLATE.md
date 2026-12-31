## Summary

- What does this PR change and why?

## Verification

- [ ] `.venv/bin/python -m unittest discover -s tests -v`
- [ ] `cd web && pnpm exec tsc --noEmit && pnpm build`
- [ ] `bash -n install.sh start.sh launcher/build.sh launcher/make-dmg.sh`
- [ ] Verified no personal paths, local databases, or secrets are included
