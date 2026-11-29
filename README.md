# SpaceOne

SpaceOne is a unified platform for developer collaboration, learning, and community engagement.

## Technology Stack

- **Frontend:** React, JavaScript, Vite
- **Backend:** Node.js, Express.js, JavaScript
- **Database:** MongoDB, Mongoose
- **Version Control:** Git, GitHub

## Local Setup Instructions

### 1. Clone the Repository

```bash
git clone https://github.com/CapstoneProject-KonnektIT/SpaceOne.git
cd SpaceOne
```

### 2. Environment Configuration

Copy the sample environment file to `.env`:

```bash
cp .env.example .env
```

Configure your environment variables in `.env` if necessary:
- `PORT`: Backend server port (default: `5000`)
- `MONGODB_URI`: MongoDB connection string (default: `mongodb://localhost:27017/spaceone`)
- `CLIENT_URL` / `FRONTEND_URL`: Frontend client origin (default: `http://localhost:5173`)
- `BACKEND_URL`: Backend public base URL for OAuth callbacks (default in dev: `http://localhost:5000`)

#### Google & GitHub OAuth 2.0 Authentication (Optional for Social Login)

To enable **Continue with Google** and **Continue with GitHub**, configure real provider credentials in `.env` (never commit secrets; see [.env.example](.env.example) and [docs/security/OAUTH_SETUP.md](docs/security/OAUTH_SETUP.md)):
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` (local default: `http://localhost:5000/api/v1/auth/google/callback`)
- `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_CALLBACK_URL` (local default: `http://localhost:5000/api/v1/auth/github/callback`)
- `VITE_API_URL` / `COOKIE_SAME_SITE` (only needed when frontend and backend are deployed on separate origins in production)

### 3. Install Dependencies

You can install all dependencies from the root:

```bash
npm run install:all
```

Or install them individually:

```bash
# Root dependencies
npm install

# Backend dependencies
cd server && npm install && cd ..

# Frontend dependencies
cd client && npm install && cd ..
```

### 4. Running the Project

Run both frontend and backend concurrently:

```bash
npm run dev
```

Or run them individually in separate terminals:

```bash
# Start backend server (runs on http://localhost:5000)
npm run server

# Start frontend development server (runs on http://localhost:5173)
npm run client
```

### Health Check

Verify the API is operational:

```bash
curl http://localhost:5000/api/health
```

Expected response:
```json
{
  "success": true,
  "message": "SpaceOne API is running"
}
```
