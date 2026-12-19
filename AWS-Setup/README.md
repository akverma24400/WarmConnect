# WarmConnect on AWS

[Project overview](../README.md) · [Live site](https://warmconnect.amplify.app/) · [Current template](../infra/WarmConnect-Public.yaml)

The deployed app uses a manually uploaded Amplify frontend and a separate CloudFormation stack named `warmconnect-dev` in Mumbai. A Git commit by itself does not change either deployment.

## Frontend builds

Run the commands below from the repository root using Node.js 24. The [frontend example](../frontend/.env.example) contains public browser settings for the demo site. For a separate installation, replace the endpoints and app client ID with your own stack outputs. Keep AWS keys, client secrets, passwords and tokens out of browser variables and commits.

| CloudFormation output | Frontend setting |
| --- | --- |
| `ApiUrl` | `VITE_API_URL` |
| `AuthUrl` | `VITE_AUTH_URL` |
| `ClientId` | `VITE_CLIENT_ID` |
| `RegistrationMode` | `VITE_REGISTRATION` |

### Manual Amplify upload

PowerShell

```powershell
Copy-Item frontend/.env.example frontend/.env.cloud
npm --prefix frontend ci
npm run build:cloud
node deployment/prepare-upload.mjs
Compress-Archive -Path frontend/dist-cloud/* -DestinationPath WarmConnect-Amplify-Fixed.zip -Force
```

Ubuntu or macOS

```sh
cp frontend/.env.example frontend/.env.cloud
npm --prefix frontend ci
npm run build:cloud
node deployment/prepare-upload.mjs
(cd frontend/dist-cloud && zip -qr ../../WarmConnect-Amplify-Fixed.zip .)
```

If you already have a customised `frontend/.env.cloud`, keep your settings and skip the copy step. Use a fresh output ZIP for each build to avoid carrying over obsolete assets.

1. Run `node start.mjs` to preview the cloud build on [localhost:5173](http://localhost:5173/). The cloud preview connects to your configured AWS database. Stop the local Vite server first if it already uses this port.
2. In Amplify, choose the existing app, then **Deployments → New deployment**. Choose the production environment, upload the generated ZIP and keep the root directory at `./`.
3. Check that the archive includes `amplify.jsonc`, `build.mjs`, `index.html` and `assets/` at the top level. The included build command copies the public files into `dist/`. Source files, private environment settings and infrastructure templates stay out of the upload.
4. After deployment, test registration with an email you control. Check that the board opens after verification and that sign-out returns to the homepage.

### Optional repository build

The [root configuration](../amplify.jsonc) installs frontend dependencies, builds the React source and publishes `frontend/dist-cloud`. Use the repository root as the build root if you later connect GitHub to Amplify. The build reads public defaults from `frontend/.env.example`. Explicit environment settings on Amplify take precedence.

## Backend

The [public template](../infra/WarmConnect-Public.yaml) includes the table, user pool and app client, HTTP API, Lambda function, execution role and log groups. The matching Lambda source lives in [backend/aws/handler.cjs](../backend/aws/handler.cjs). The cloud test suite checks that the embedded code stays in sync with the handler.

- For the existing stack, keep the current `AmplifyUrl`, tags and region. Use **Update** only when you actually have infrastructure changes. Check the change preview for unexpected replacements, particularly the table and user pool.
- For an independent installation, first create an Amplify app and obtain its assigned HTTPS URL. Create a stack from the public template with your own URL as `AmplifyUrl`. Review the IAM permissions. Use the resulting stack outputs for the browser settings and rebuild the site. Cloud resources can incur charges.
- The [invitation-only template](../infra/WarmConnect-Hosting-v2.yaml) records the earlier configuration. For future releases, change registration in the current template and update the frontend setting together. Disabling new registrations leaves existing accounts in place.

## Verify a release

| Check | Expected result |
| --- | --- |
| Anonymous request to `GET /api/board` | HTTP 401 |
| Signed-in request to `GET /api/board` | HTTP 200 and the member’s board |
| New donation followed by a reload | The donation remains visible |
| Second member reserves the bundle | Only that volunteer sees the pickup code |
| CloudWatch | API requests in `/warmconnect/warmconnect-dev/http` and function logs in `/aws/lambda/warmconnect-dev-board` |

The [original architecture sketch](images/WarmConnect-AWS-Architecture.svg) shows a proposed GitHub integration. The [current architecture](../README.md#aws-architecture) reflects the manual upload used for this release.
