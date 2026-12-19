<h1 align="center"><img src="frontend/public/logo.svg" width="34" alt=""> WarmConnect</h1>

<p align="center"><strong>Winter donation pickups for Dehradun</strong></p>

<p align="center">
  <a href="https://warmconnect.amplify.app/"><strong>Open the live app</strong></a> ·
  <a href="#run-locally">Run locally</a> ·
  <a href="#aws-architecture">AWS architecture</a> ·
  <a href="#aws-screenshots">AWS screenshots</a> ·
  <a href="AWS-Setup/README.md">Deployment guide</a>
</p>

WarmConnect helps donors and volunteers in Dehradun get blankets, jackets and winter kits to local shelters. When two volunteers offer to collect the same jacket, **only one can reserve it**. The donor checks a private code at pickup and confirms delivery once the shelter acknowledges receipt.

![WarmConnect pickup board showing an urgent jacket for Sunrise Shelter and the Reserve pickup button](AWS-Setup/images/02-board.png)

> **Demo project.** The three shelters are fictional. All signed-in members can read pickup locations and notes. Use sample details and leave out phone numbers, home addresses and other personal information.

## From donation to delivery

| Stage | What happens |
| --- | --- |
| **Available** | A donor posts blankets, jackets or winter kits with a quantity, meeting point and destination. Volunteers can search, filter by urgency or save a listing. |
| **Reserved** | A different member claims the bundle. Only that volunteer receives the six-digit pickup code. Releasing the hold or letting it expire makes the bundle available again. |
| **In transit** | At pickup, the donor enters the volunteer’s code under **My activity → My donations → Verify handoff**. The timer stops. |
| **Delivered** | After the shelter confirms receipt outside the app, the donor marks the bundle delivered. Its quantity is added to the shelter total once. |

<details>
<summary><strong>Follow the jacket pickup in five screenshots</strong></summary>

### 1. Post a donation

The donor lists one jacket for Sunrise Shelter and flags the pickup as urgent.

![Donation form with one jacket, Sunrise Shelter and the urgent option selected](AWS-Setup/images/01-form.png)

### 2. Reserve the jacket

The volunteer can see the remaining time and reopen the private code under **My pickups**.

![Volunteer activity showing a reserved jacket with a countdown and a View pickup code button](AWS-Setup/images/03-reserved.png)

### 3. Verify the handoff

The volunteer gets confirmation that the donor checked the code. The jacket is now in transit.

![Pickup dialog confirming that the donor verified the code and the volunteer can deliver the bundle](AWS-Setup/images/04-delivered.png)

### 4. Review completed donations

The donor can see the delivered Sunrise Shelter jacket alongside other open and completed donations.

![My donations showing the delivered jacket for Sunrise Shelter and other donations](AWS-Setup/images/00-homepage.png)

### 5. Check the shelter totals

This demo shows four items delivered across the drive. Each shelter lists open pickups and delivered items separately.

![Community shelters dashboard with four delivered items and a breakdown by shelter](AWS-Setup/images/05-shelters.png)

</details>

## Run locally

With **Node.js 24**, npm and Git installed, run these commands from a terminal.

```bash
git clone https://github.com/akverma24400/WarmConnect.git
cd WarmConnect
npm start
```

Open **[127.0.0.1:4000](http://127.0.0.1:4000/)**. The repository includes a built frontend, and the server creates a SQLite database with six sample donations on first launch. No package installation, AWS account or environment file is required for this demo.

### Try both roles in one browser

1. As **Ravi Singh**, find **8 blankets** and choose **Reserve pickup → Confirm reservation**. Note the code.
2. Close the dialog, select the profile initials and switch to **Neha Sharma**.
3. Open **My activity → My donations → Verify handoff**. Enter the code and select **Verify code**.
4. Simulate the shelter confirming receipt. Choose **Confirm delivery → Mark as delivered**.
5. Open **Shelters**. On a fresh database, Asha Night Shelter now shows **8 items delivered**.

The profile switcher is local only. On the [hosted app](https://warmconnect.amplify.app/), choose **Create account** and verify your email. To test both roles, use two accounts in separate browser sessions.

## AWS architecture

AWS Amplify serves the React and Tailwind CSS frontend. The backend runs in **Mumbai (`ap-south-1`)** under the `warmconnect-dev` CloudFormation stack.

```mermaid
flowchart TD
    A["AWS Amplify"] -->|React app| B["Browser"]
    B <-->|Sign in| C["Amazon Cognito"]
    B -->|Access token| G["API Gateway"]
    G -->|Authorized request| L["AWS Lambda · Node.js 24"]
    I["IAM execution role"] -.->|Permissions| L
    L <-->|Read and write| D["Amazon DynamoDB"]
    G -.->|Access logs| W["CloudWatch"]
    L -.->|Function logs| W
    classDef client fill:#fff0dc,stroke:#b6532c,color:#683019
    classDef service fill:#e4f3ed,stroke:#32765d,color:#153d30
    classDef support fill:#f2f1ec,stroke:#888479,color:#373733
    class A,B client
    class G,L,D service
    class C,I,W support
```

**Identity.** The [browser client](frontend/src/cloud.js) uses Cognito’s authorization code flow with PKCE. API Gateway validates the access token. Lambda identifies the member from verified token claims.

**Competing reservations.** If two volunteers reserve the same bundle at once, the [Lambda handler](backend/aws/handler.cjs) asks DynamoDB to write only if the record revision still matches. One reservation succeeds. The other request receives HTTP `409` and the board refreshes.

**Monitoring.** The hosted board refreshes every 20 seconds while the tab is visible. CloudWatch records API routes, status codes and response times in `/warmconnect/warmconnect-dev/http`. Function logs go to `/aws/lambda/warmconnect-dev-board`.

<details>
<summary><strong>HTTP API routes and permissions</strong></summary>

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/board` | Read the signed-in member’s board, saved items and shelter data. |
| POST | `/api/donations` | Create a donation with a category, quantity, pickup point and destination. |
| POST | `/api/donations/{id}/{action}` | Save, unsave, reserve, release, verify handoff, confirm delivery or remove a listing. |

The hosted API requires a Cognito access token. An anonymous request to `GET /api/board` returns HTTP `401`. The [local demo](docs/local-demo.md#local-api) uses sample profiles instead. Only the donor can verify a handoff or confirm delivery, and only the reserving volunteer can release a hold.

</details>

## AWS screenshots

<details>
<summary><strong>Deployment · Amplify and CloudFormation</strong></summary>

**AWS Amplify** shows a successful ZIP deployment to [warmconnect.amplify.app](https://warmconnect.amplify.app/).

![Amplify overview showing the successful production ZIP upload and public domain](AWS-Setup/images/06-amplify.png)

**AWS CloudFormation** lists the resources that make up the backend, including the API, authorizer, function, IAM role and donations table.

![CloudFormation resources for warmconnect-dev with completed creation and update statuses](AWS-Setup/images/10-stack.png)

</details>

<details>
<summary><strong>Monitoring · API requests, Lambda invocations and DynamoDB reads</strong></summary>

**API Gateway access logs.** Filtering CloudWatch for `{ $.route = "POST /api/donations" }` isolates requests to create a donation.

![CloudWatch log events filtered to the donation creation route](AWS-Setup/images/07-cloudwatch.png)

**AWS Lambda.** The monitoring view tracks invocations, execution duration, errors and success rate for `warmconnect-dev-board`.

![Lambda monitoring graphs for the WarmConnect board function](AWS-Setup/images/08-lambda.png)

**Amazon DynamoDB.** The CloudWatch graph shows consumed read capacity over the selected time window.

![CloudWatch graph of DynamoDB consumed read capacity](AWS-Setup/images/09-dynamodb.png)

</details>

## Develop and test

From the repository root, install the frontend dependencies with `npm --prefix frontend ci`.

| Terminal | Command | Purpose |
| --- | --- | --- |
| 1 | `npm start` | Run the local API and bundled interface on port 4000. |
| 2 | `npm run dev` | Open [Vite on port 5173](http://127.0.0.1:5173/) to see frontend edits immediately. |

Run `npm run build` to refresh the bundled UI. For custom ports, database paths or hold times, see the [backend settings](backend/.env.example) and [local configuration guide](docs/local-demo.md#optional-settings).

### Project layout

| Path | Purpose |
| --- | --- |
| [frontend/src](frontend/src/) | React views, pickup dialogs, session handling and API requests |
| [backend/src](backend/src/) | Local Node.js server and SQLite storage |
| [backend/aws](backend/aws/) | Lambda handler and tests using a local DynamoDB emulator |
| [infra](infra/) | CloudFormation templates for public and invitation-only registration |
| [deployment](deployment/) | Scripts and configuration for the Amplify ZIP |
| [docs/local-demo.md](docs/local-demo.md) | Local settings, API examples, data reset and troubleshooting |

### Automated tests

```bash
npm test
npm --prefix backend/aws ci
npm run test:aws
```

The two suites cover the donation lifecycle, simultaneous reservations, expiry, permissions, failed code attempts and duplicate delivery. The AWS suite uses simulated gateway claims and checks that the Lambda code embedded in CloudFormation matches the tested handler. It runs without live AWS credentials.

## Deploy your own copy

1. Create an Amplify app and note its HTTPS production URL.
2. Deploy [WarmConnect-Public.yaml](infra/WarmConnect-Public.yaml) with CloudFormation. Set `AmplifyUrl` to that URL. This template enables self-service sign-up with email verification.
3. Copy [frontend/.env.example](frontend/.env.example) to `frontend/.env.cloud`. Replace the demo settings with your own stack outputs.

| Stack output | Frontend setting |
| --- | --- |
| `ApiUrl` | `VITE_API_URL` |
| `AuthUrl` | `VITE_AUTH_URL` |
| `ClientId` | `VITE_CLIENT_ID` |
| `RegistrationMode` | `VITE_REGISTRATION` |

```bash
npm --prefix frontend ci
npm run build:cloud
node deployment/prepare-upload.mjs
```

Create a ZIP of the **contents** of `frontend/dist-cloud/` and upload the archive to Amplify. Follow the [AWS setup guide](AWS-Setup/README.md) for Windows and Linux commands and release checks. Keep passwords, AWS access keys and client secrets out of the browser build. AWS usage may incur charges.

This deployment uses manual ZIP uploads. Pushing a Git commit alone leaves the hosted app unchanged. EC2 was used for development and is outside the live request path.

## Before a real winter drive

Confirm shelter partnerships, agree on a way for shelters to acknowledge receipt, and add moderation for public meeting points. The board currently loads every donation in a drive. For larger drives, return results in pages and add per-member request limits.

---

Built by **[Akash Verma](https://github.com/akverma24400)** for [Winter Hacks](https://www.wemakedevs.org/aws/winter).

ChatGPT and OpenAI Codex assisted with implementation, AWS configuration, debugging, tests and documentation. The winter illustration was created with ChatGPT. [Third-party credits and licenses](frontend/public/THIRD-PARTY.txt)
