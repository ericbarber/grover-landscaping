"""Create a private Keycloak import from the existing synthetic review profiles."""
import argparse
import json
import os
from pathlib import Path
import secrets
from urllib.parse import urlsplit

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("profiles", type=Path)
parser.add_argument("output", type=Path)
parser.add_argument("origin")
args = parser.parse_args()
origin = args.origin.rstrip("/")
if urlsplit(origin).scheme != "https" or urlsplit(origin).path:
    parser.error("Use the exact HTTPS review origin")
os.umask(0o077)
profiles = json.loads(args.profiles.read_text())["local_reviewers"]
users, credentials = [], []
for profile in profiles:
    name = profile["display_name"].split(" — ")[0]
    password = secrets.token_urlsafe(18)
    email = profile["verified_email"]
    users.append(dict(id=profile["user_id"], username=email, email=email,
                      firstName=name, lastName="Review", enabled=True, emailVerified=True,
                      groups=profile["roles"], credentials=[dict(type="password", value=password, temporary=False)]))
    credentials.append(f"{name}\t{email}\t{password}")
client_id = "grover-phone"
def access_claim(name, value):
    return {"name": name, "protocol": "openid-connect", "protocolMapper": "oidc-hardcoded-claim-mapper",
            "config": {"claim.name": name, "claim.value": value, "jsonType.label": "String", "access.token.claim": "true", "id.token.claim": "false"}}
mappers = [access_claim("client_id", client_id), access_claim("token_use", "access"),
           {"name": "workspace roles", "protocol": "openid-connect", "protocolMapper": "oidc-group-membership-mapper",
            "config": {"claim.name": "cognito:groups", "full.path": "false", "access.token.claim": "true", "id.token.claim": "true"}}]
realm = dict(realm="grover", displayName="Grover", loginTheme="grover", enabled=True, bruteForceProtected=True, sslRequired="none",
             groups=[{"name": r} for r in sorted({r for p in profiles for r in p["roles"]})],
             registrationAllowed=False, users=users,
             clients=[dict(clientId=client_id, enabled=True, publicClient=True, standardFlowEnabled=True,
                           directAccessGrantsEnabled=False, redirectUris=[origin+"/auth/callback"], webOrigins=[origin],
                           attributes={"pkce.code.challenge.method": "S256", "post.logout.redirect.uris": origin+"/app"},
                           protocolMappers=mappers)])
args.output.mkdir(mode=0o700, parents=True, exist_ok=True)
with (args.output / "grover-realm.json").open("x") as target:
    json.dump(realm, target)
with (args.output / "accounts.tsv").open("x") as target:
    target.write("Name\tSign-in email\tReview password\n"+"\n".join(credentials)+"\n")
