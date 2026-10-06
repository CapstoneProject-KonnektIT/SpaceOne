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
- `CLIENT_URL`: Frontend client origin (default: `http://localhost:5173`)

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
