# SmartPrep – Academic Excellence Platform

SmartPrep is a professional examination and academic prep platform designed for high-stakes testing, live monitoring, and student progress tracking.

**This application was built and is maintained by Heteo.**

## Key Features
- **Secure Exam Room**: Prevent cheating with fullscreen enforcement and tab-switch detection.
- **Live Monitoring**: Administrators can monitor student progress and exam violations in real-time.
- **Progress Tracking**: Detailed results and performance analytics for students.
- **Multi-Institution Support**: Manage multiple institutions and student levels effortlessly.

## Getting Started

### Prerequisites
- Node.js (v18 or later)
- Firebase Account

### Installation
1.  **Clone the repository**:
    ```bash
    git clone https://github.com/nelymsjnrprog/smartprep.git
    ```
2.  **Install dependencies**:
    ```bash
    npm install
    ```
3.  **Run the development server**:
    ```bash
    npm run dev
    ```

### Deployment
The application is optimized for Firebase Hosting. Configure the Paystack secret before deploying the membership payment verifier:
```bash
firebase functions:secrets:set PAYSTACK_SECRET_KEY
npm run build
firebase deploy --only functions,firestore:rules,hosting:smartprep
```

The first admin visit to the dashboard backfills the published-quiz catalog used by students. New quiz publications are synced automatically.
