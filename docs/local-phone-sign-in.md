# Phone review account sign-in

The HTTPS phone preview uses a private Keycloak realm for password sign-in. The public client uses the authorization code flow with S256 PKCE. Each synthetic user has the same subject as its existing Grover identity so visits, memberships and unread state stay associated with that person. The API verifies the signature, issuer, access token purpose and client before loading access. Production continues to use the configured Cognito provider.

## Recreate a local realm

1. Save the isolated seed environment’s public reviewer profiles from `/auth/config` before switching modes. Run `python3 scripts/create-phone-review-realm.py PROFILES.json PRIVATE_DIRECTORY HTTPS_ORIGIN`. Keep the generated credentials and realm import outside source control. The generator creates new files and preserves existing ones.
2. Mount `infra/keycloak/themes/grover` at `/opt/keycloak/themes/grover` before starting the provider. The generated realm selects its Grover login theme. For an existing local realm using the default theme, set `spi-theme-default=grover` in the review provider configuration. Import `grover-realm.json` into a local Keycloak instance configured with the public HTTPS hostname and relative path `/identity`. Give the provider a persistent volume. Expose the Grover realm and browser resources through the trusted HTTPS reverse proxy. Keep administration local. The provisioned client uses exact callback and logout destinations.
3. Set `AUTH_MODE=local_oidc`, `LOCAL_OIDC_CLIENT_ID=grover-phone` and `LOCAL_OIDC_ISSUER=HTTPS_ORIGIN/identity/realms/grover` on the review API. Set `LOCAL_OIDC_JWKS_URL` to the trusted provider's internal `/identity/realms/grover/protocol/openid-connect/certs` address. Restart the API with the matching frontend build. The production environment rejects local OIDC mode.
4. Open `/app`, sign in with a seeded email and the corresponding generated password, then open the account menu to sign out. Use separate browser sessions for concurrent owner and crew testing. The server returns 401 for protected requests carrying only the former reviewer header.

## Verify the Home Screen badge

Open the installed app as Jamie and enable phone alerts under the bell’s notification settings. Compare the bell’s unread total with the Home Screen icon. Mark an existing message unread to test a positive count, then choose **Mark all as read** to check clearing. **Send test push** on an enrolled device sends the current unread total without creating a message. A count of zero clears the icon. The system’s per-app Badges setting also controls visibility. The physical iPhone review remains open until the count appears and clears on the handset.
