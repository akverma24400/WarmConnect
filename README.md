# WarmConnect

**[Open the live app](https://warmconnect.amplify.app/) · [Run the local demo](docs/local-demo.md) · [AWS setup](AWS-Setup/README.md)**

WarmConnect helps people in Dehradun coordinate winter donations. A donor can offer a bundle of blankets, jackets or winter kits, and a volunteer can reserve it for delivery to a shelter. A 15-minute hold and a private pickup code help the two people coordinate the handoff.

Built by [Akash Verma](https://github.com/akverma24400) for the AWS Winter Challenge.

> **Demo data** — The three shelter listings are examples. Use fictional donation details when testing. All signed-in members can read pickup locations and notes, so leave out phone numbers and home addresses.

## See a donation through to delivery

| Stage | What happens |
| --- | --- |
| Available | A donor chooses an item, quantity, public meeting point and shelter. Volunteers can search or filter the board. |
| Reserved | A different member claims the bundle for 15 minutes. Only the reserving volunteer receives the six-digit code. |
| In transit | The donor checks the volunteer’s code under **My activity → My donations**. |
| Delivered | The donor confirms delivery once the shelter acknowledges receipt. Its delivered total updates. |

A volunteer can release a reservation. An expired hold makes the bundle available again. The server checks the current record version when saving changes, so two volunteers cannot win the same pickup.

## Try it in two minutes

### Hosted app

Open [warmconnect.amplify.app](https://warmconnect.amplify.app/), choose **Create account** and enter the verification code sent by email. Existing members can choose **Sign in**. Use two separate accounts in separate browser sessions to test a delivery, one for each role.

### Local demo

With Node.js 24 and npm installed, run these commands from a terminal.

```sh
git clone https://github.com/akverma24400/WarmConnect.git
cd WarmConnect
npm start
```

Open [127.0.0.1:4000](http://127.0.0.1:4000/). The repository includes the local frontend build. The server creates a SQLite database with six sample donations on first use. No AWS account or dependency installation is needed for this demo.

1. As **Ravi Singh**, reserve **8 blankets** and note the pickup code.
2. Use the avatar to switch to **Neha Sharma**, the donor.
3. Open **My activity → My donations**, choose **Verify handoff**, and enter the code.
4. Confirm delivery and check **Shelters** for the updated total.

The profile switcher is for local testing only. The [local guide](docs/local-demo.md) explains development mode, settings and API examples.

## AWS architecture

```mermaid
flowchart TD
  A["AWS Amplify"] -->|Serves React app| B["Browser"]
  B -->|Register or sign in| C["Amazon Cognito"]
  C -->|Authorization code| B
  B -->|Access token| G["API Gateway"]
  G -->|Validated request| L["AWS Lambda"]
  L -->|Read or update| D["DynamoDB"]
  I["IAM execution role"] -.->|Permissions| L
  G -.->|Access logs| W["CloudWatch"]
  L -.->|Function logs| W
```

Amplify hosts the React and Tailwind frontend. The browser uses the OAuth authorization code flow with PKCE. API Gateway validates access tokens before invoking the Node.js function. Lambda derives the member identity from verified claims and uses conditional writes in DynamoDB.

[CloudFormation](infra/WarmConnect-Public.yaml) defines the backend in Mumbai (`ap-south-1`). The current frontend was uploaded manually to Amplify. The repository also includes a build configuration for an optional Git connection. EC2 served as a development machine and is outside the request path.

## Source layout

| Path | Contents |
| --- | --- |
| [frontend/src](frontend/src/) | React board, donation forms, account registration and session management |
| [backend/aws](backend/aws/) | Lambda handler and isolated DynamoDB tests |
| [backend/src](backend/src/) | Local HTTP server and SQLite demo |
| [infra](infra/) | CloudFormation templates for public and invitation-only registration |
| [deployment](deployment/) | Packaging scripts and configuration for a manual Amplify upload |
| [amplify.jsonc](amplify.jsonc) | Source build settings for Amplify |
| [AWS-Setup](AWS-Setup/) | Deployment guide and the original architecture sketch |

## Tests and development

Run these commands from the repository root. The AWS tests use a local DynamoDB emulator and simulated gateway claims. They do not send verification emails or write to the live table.

```sh
npm test
npm --prefix backend/aws ci
npm run test:aws
```

To edit the UI, install the frontend dependencies with `npm --prefix frontend ci`. Run `npm start` and `npm run dev` in separate terminals. Use `npm run build` to refresh the bundled local demo. For the authenticated build, follow the [AWS guide](AWS-Setup/README.md).

## Deployment notes

The board currently reads a single drive and refreshes every 20 seconds while the signed-in tab is visible. For a larger rollout, confirm shelter partnerships, plan moderation, review email quotas and introduce pagination and per-member request limits.

[Third-party notices](frontend/public/THIRD-PARTY.txt)
