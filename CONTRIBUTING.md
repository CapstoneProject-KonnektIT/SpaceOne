# Contributing to SpaceOne

Thank you for contributing to SpaceOne! To ensure smooth collaboration across all team members, please follow the Git branching and pull request workflow outlined below.

---

## Git Branching Strategy

We follow a structured branch workflow:

- `main`: Production-ready code.
- `develop`: Integration branch where all completed features are merged.
- `feature/*`: Feature branches for individual tasks and modules.

> **Important:** Never push feature work directly to `main` or `develop`.

---

## Developer Workflow

### 1. Pull the Latest Develop Branch
Always start by ensuring your local `develop` branch is up to date:
```bash
git checkout develop
git pull origin develop
```

### 2. Create a Feature Branch
Create a descriptive branch using the naming convention `feature/<issue-or-task-name>`:
```bash
# Example:
git checkout -b feature/12-user-auth
```

### 3. Work on Your Feature
Implement your module changes, keeping commits focused, clean, and well-described.

### 4. Commit Changes
Use conventional commit messages:
```bash
git add .
git commit -m "feat(auth): implement user registration route"
```

### 5. Push Feature Branch
Push your local branch to the remote repository:
```bash
git push origin feature/12-user-auth
```

### 6. Open a Pull Request
- Target `develop` as the base branch.
- Provide a clear title and description of changes.
- Reference any related issues.

### 7. Code Review & CI
- Ensure all CI workflow checks pass.
- Request reviews from relevant team members.
- Address any feedback received.

### 8. Merge
Once approved and CI checks pass, merge the PR into `develop`.
