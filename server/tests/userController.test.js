const userController = require('../src/controllers/userController');
const userService = require('../src/services/userService');

jest.mock('../src/services/userService');

const createMockResponse = () => {
    const res = {};
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    return res;
};

const mockSafeUser = {
    id: '507f1f77bcf86cd799439011',
    firstName: 'Jane',
    lastName: 'Doe',
    email: 'jane.doe@example.com',
    profilePicture: 'https://example.com/avatar.png',
    accountStatus: 'active',
    emailVerifiedAt: null,
    lastLoginAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
};

describe('userController', () => {
    let res;
    let next;

    beforeEach(() => {
        jest.clearAllMocks();
        res = createMockResponse();
        next = jest.fn();
    });

    describe('register', () => {
        test('successfully registers a user with HTTP 201', async () => {
            const req = {
                body: {
                    firstName: 'Jane',
                    lastName: 'Doe',
                    email: 'jane.doe@example.com',
                    password: 'SecurePassword123!'
                }
            };

            userService.registerUser.mockResolvedValue(mockSafeUser);

            await userController.register(req, res, next);

            expect(userService.registerUser).toHaveBeenCalledWith(req.body);
            expect(res.status).toHaveBeenCalledWith(201);
            expect(res.json).toHaveBeenCalledWith({
                success: true,
                message: 'User registered successfully',
                data: mockSafeUser
            });
            expect(res.json.mock.calls[0][0].data).not.toHaveProperty('passwordHash');
            expect(next).not.toHaveBeenCalled();
        });

        test('forwards 400 error when request body is missing or invalid', async () => {
            const req = { body: null };

            await userController.register(req, res, next);

            expect(userService.registerUser).not.toHaveBeenCalled();
            expect(next).toHaveBeenCalledTimes(1);
            const error = next.mock.calls[0][0];
            expect(error.statusCode).toBe(400);
            expect(error.message).toBe('Request body must be a valid JSON object');
        });

        test('forwards service errors (e.g., 409 duplicate email) to next', async () => {
            const req = {
                body: {
                    firstName: 'Jane',
                    email: 'duplicate@example.com',
                    password: 'SecurePassword123!'
                }
            };

            const serviceError = new Error('Email is already registered');
            serviceError.statusCode = 409;
            userService.registerUser.mockRejectedValue(serviceError);

            await userController.register(req, res, next);

            expect(next).toHaveBeenCalledWith(serviceError);
            expect(res.status).not.toHaveBeenCalled();
        });
    });

    describe('login', () => {
        test('successfully logs in with HTTP 200 and access token', async () => {
            const req = {
                body: {
                    email: 'jane.doe@example.com',
                    password: 'SecurePassword123!'
                }
            };

            const loginPayload = {
                user: mockSafeUser,
                accessToken: 'mock.jwt.token'
            };

            userService.loginUser.mockResolvedValue(loginPayload);

            await userController.login(req, res, next);

            expect(userService.loginUser).toHaveBeenCalledWith(req.body);
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith({
                success: true,
                message: 'Login successful',
                data: loginPayload
            });
            expect(res.json.mock.calls[0][0].data.user).not.toHaveProperty('passwordHash');
            expect(next).not.toHaveBeenCalled();
        });

        test('forwards 400 error when request body is missing', async () => {
            const req = { body: undefined };

            await userController.login(req, res, next);

            expect(userService.loginUser).not.toHaveBeenCalled();
            expect(next).toHaveBeenCalledTimes(1);
            expect(next.mock.calls[0][0].statusCode).toBe(400);
        });

        test('forwards service 401 error on invalid credentials', async () => {
            const req = {
                body: {
                    email: 'wrong@example.com',
                    password: 'wrong'
                }
            };

            const authError = new Error('Invalid email or password');
            authError.statusCode = 401;
            userService.loginUser.mockRejectedValue(authError);

            await userController.login(req, res, next);

            expect(next).toHaveBeenCalledWith(authError);
        });

        test('forwards service 403 error on inactive account', async () => {
            const req = {
                body: {
                    email: 'inactive@example.com',
                    password: 'ValidPassword123!'
                }
            };

            const statusError = new Error('This account is not active');
            statusError.statusCode = 403;
            userService.loginUser.mockRejectedValue(statusError);

            await userController.login(req, res, next);

            expect(next).toHaveBeenCalledWith(statusError);
        });
    });

    describe('getUser', () => {
        test('retrieves profile for authenticated user without explicit params', async () => {
            const req = {
                user: { id: '507f1f77bcf86cd799439011' }
            };

            userService.getUserById.mockResolvedValue(mockSafeUser);

            await userController.getUser(req, res, next);

            expect(userService.getUserById).toHaveBeenCalledWith('507f1f77bcf86cd799439011');
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith({
                success: true,
                message: 'User profile retrieved successfully',
                data: mockSafeUser
            });
        });

        test('retrieves profile when requested params id matches authenticated user id', async () => {
            const req = {
                user: { id: '507f1f77bcf86cd799439011' },
                params: { id: '507f1f77bcf86cd799439011' }
            };

            userService.getUserById.mockResolvedValue(mockSafeUser);

            await userController.getUser(req, res, next);

            expect(userService.getUserById).toHaveBeenCalledWith('507f1f77bcf86cd799439011');
            expect(res.status).toHaveBeenCalledWith(200);
        });

        test('allows platformAdmin to retrieve another user profile', async () => {
            const req = {
                user: { id: 'admin123', role: 'platformAdmin' },
                params: { id: '507f1f77bcf86cd799439011' }
            };

            userService.getUserById.mockResolvedValue(mockSafeUser);

            await userController.getUser(req, res, next);

            expect(userService.getUserById).toHaveBeenCalledWith('507f1f77bcf86cd799439011');
            expect(res.status).toHaveBeenCalledWith(200);
        });

        test('forwards 401 when authentication is missing', async () => {
            const req = { params: { id: '507f1f77bcf86cd799439011' } };

            await userController.getUser(req, res, next);

            expect(userService.getUserById).not.toHaveBeenCalled();
            expect(next).toHaveBeenCalledTimes(1);
            expect(next.mock.calls[0][0].statusCode).toBe(401);
        });

        test('forwards 403 when regular user attempts to view another user profile', async () => {
            const req = {
                user: { id: 'userA' },
                params: { id: 'userB' }
            };

            await userController.getUser(req, res, next);

            expect(userService.getUserById).not.toHaveBeenCalled();
            expect(next).toHaveBeenCalledTimes(1);
            expect(next.mock.calls[0][0].statusCode).toBe(403);
            expect(next.mock.calls[0][0].message).toContain('Forbidden');
        });

        test('forwards 404 service error when user is not found', async () => {
            const req = {
                user: { id: 'nonexistentId' }
            };

            const notFoundError = new Error('User not found');
            notFoundError.statusCode = 404;
            userService.getUserById.mockRejectedValue(notFoundError);

            await userController.getUser(req, res, next);

            expect(next).toHaveBeenCalledWith(notFoundError);
        });
    });

    describe('updateProfile', () => {
        test('updates own profile with HTTP 200', async () => {
            const req = {
                user: { id: '507f1f77bcf86cd799439011' },
                body: { firstName: 'Janet' }
            };

            const updatedUser = { ...mockSafeUser, firstName: 'Janet' };
            userService.updateUserProfile.mockResolvedValue(updatedUser);

            await userController.updateProfile(req, res, next);

            expect(userService.updateUserProfile).toHaveBeenCalledWith(
                '507f1f77bcf86cd799439011',
                req.body
            );
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith({
                success: true,
                message: 'User profile updated successfully',
                data: updatedUser
            });
        });

        test('forwards 401 when authentication is missing', async () => {
            const req = { body: { firstName: 'Janet' } };

            await userController.updateProfile(req, res, next);

            expect(userService.updateUserProfile).not.toHaveBeenCalled();
            expect(next.mock.calls[0][0].statusCode).toBe(401);
        });

        test('forwards 400 when body is not an object', async () => {
            const req = {
                user: { id: '507f1f77bcf86cd799439011' },
                body: null
            };

            await userController.updateProfile(req, res, next);

            expect(userService.updateUserProfile).not.toHaveBeenCalled();
            expect(next.mock.calls[0][0].statusCode).toBe(400);
        });

        test('forwards 403 when regular user attempts to update another user profile', async () => {
            const req = {
                user: { id: 'userA' },
                params: { id: 'userB' },
                body: { firstName: 'Janet' }
            };

            await userController.updateProfile(req, res, next);

            expect(userService.updateUserProfile).not.toHaveBeenCalled();
            expect(next.mock.calls[0][0].statusCode).toBe(403);
        });

        test('allows admin to update another user profile', async () => {
            const req = {
                user: { id: 'admin1', role: 'admin' },
                params: { id: 'targetUser' },
                body: { firstName: 'Janet' }
            };

            userService.updateUserProfile.mockResolvedValue(mockSafeUser);

            await userController.updateProfile(req, res, next);

            expect(userService.updateUserProfile).toHaveBeenCalledWith('targetUser', req.body);
            expect(res.status).toHaveBeenCalledWith(200);
        });

        test('forwards service errors to next', async () => {
            const req = {
                user: { id: '507f1f77bcf86cd799439011' },
                body: { invalidField: 'test' }
            };

            const serviceError = new Error('No valid profile fields provided');
            serviceError.statusCode = 400;
            userService.updateUserProfile.mockRejectedValue(serviceError);

            await userController.updateProfile(req, res, next);

            expect(next).toHaveBeenCalledWith(serviceError);
        });
    });

    describe('disableAccount', () => {
        test('disables own account with HTTP 200', async () => {
            const req = {
                user: { id: '507f1f77bcf86cd799439011' }
            };

            const disabledUser = { ...mockSafeUser, accountStatus: 'disabled' };
            userService.disableUserAccount.mockResolvedValue(disabledUser);

            await userController.disableAccount(req, res, next);

            expect(userService.disableUserAccount).toHaveBeenCalledWith('507f1f77bcf86cd799439011');
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith({
                success: true,
                message: 'User account disabled successfully',
                data: disabledUser
            });
        });

        test('forwards 401 when authentication is missing', async () => {
            const req = {};

            await userController.disableAccount(req, res, next);

            expect(userService.disableUserAccount).not.toHaveBeenCalled();
            expect(next.mock.calls[0][0].statusCode).toBe(401);
        });

        test('forwards 403 when regular user attempts to disable another user account', async () => {
            const req = {
                user: { id: 'userA' },
                params: { id: 'userB' }
            };

            await userController.disableAccount(req, res, next);

            expect(userService.disableUserAccount).not.toHaveBeenCalled();
            expect(next.mock.calls[0][0].statusCode).toBe(403);
        });

        test('allows platformAdmin to disable another user account', async () => {
            const req = {
                user: { id: 'admin1', role: 'platformAdmin' },
                params: { id: 'userB' }
            };

            userService.disableUserAccount.mockResolvedValue({
                ...mockSafeUser,
                id: 'userB',
                accountStatus: 'disabled'
            });

            await userController.disableAccount(req, res, next);

            expect(userService.disableUserAccount).toHaveBeenCalledWith('userB');
            expect(res.status).toHaveBeenCalledWith(200);
        });

        test('forwards service errors (e.g. 404) to next', async () => {
            const req = {
                user: { id: '507f1f77bcf86cd799439011' }
            };

            const notFoundError = new Error('User not found');
            notFoundError.statusCode = 404;
            userService.disableUserAccount.mockRejectedValue(notFoundError);

            await userController.disableAccount(req, res, next);

            expect(next).toHaveBeenCalledWith(notFoundError);
        });
    });
});
