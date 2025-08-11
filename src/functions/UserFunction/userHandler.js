const userController = require('../../common/controllers/user-controller');
const UserMiddleware = require('../../common/middleware/user-middleware');
const AuthenticationMiddleware = require('../../common/middleware/auth-middleware');

// Helper to run middleware in Azure Functions style
async function runMiddlewares(middlewares, req, ctx) {
    let idx = 0;
    let result;
    const next = async () => {
        if (idx < middlewares.length) {
            const mw = middlewares[idx++];
            result = await mw(req, ctx, next);
            if (result && result.status) {
                // If middleware returns an error object, stop and return it
                return result;
            }
        }
    };
    result = await next();
    return result;
}

module.exports = async (request, context) => {
    const url = request.url;
    const method = request.method;

    // /user/register POST
    if (url.includes('/register') && method === 'POST') {
        const body = await request.json();
        context.log('Register User Request Body:', body);
        const error = await UserMiddleware.validateRegister(body, context);
        if (error && error.status) return error;
        return await userController.registerUser(body, context);
    }

    // /user/reset-email-otp-send POST
    if (url.includes('/reset-email-otp-send') && method === 'POST') {
        const body = await request.json();
        context.log('Reset Email OTP Send Request Body:', body);
        const error = await UserMiddleware.resetEmailOtpSend(body, context);
        if (error && error.status) return error;
        return await userController.resetEmailOtpSend(body, context);
    }

    // /user/reset-email-otp-verify POST
    if (url.includes('/reset-email-otp-verify') && method === 'POST') {
        const body = await request.json();
        context.log('Reset Email OTP Verify Request Body:', body);
        const error = await UserMiddleware.validateRegisterUserOtp(body, context);
        if (error && error.status) return error;
        return await userController.validateRegisterUserOtp(body, context);
    }

    // /user/reset-password POST
    if (url.includes('/reset-password') && method === 'POST') {
        const body = await request.json();
        context.log('Reset Password Request Body:', body);
        const error = await UserMiddleware.validateResetPassword(body, context);
        if (error && error.status) return error;
        return await userController.resetPassword(body, context);
    }

    // /user/login POST
    if (url.includes('/login') && method === 'POST') {
        const body = await request.json();

        const data = {
            email: body.email,
            password: body.password,
        }
        const error = await UserMiddleware.validateLoginDetails(data, context);
        if (error && error.status) return error;
        return await userController.loginUser(data, context);
    }

    // /user/roles GET
    if (url.includes('/roles') && method === 'GET') {
        const error = await runMiddlewares([AuthenticationMiddleware], request, context);
        if (error) return error;
        return await userController.getRoles(request, context);
    }

    // /user/user-list/:id GET
    if (url.match(/\/user-list\/([^\/]+)/) && method === 'GET') {
        const error = await runMiddlewares([AuthenticationMiddleware, UserMiddleware.validateUserList], request, context);
        if (error) return error;
        context.log("stpe-2")
        return await userController.getUserList(request, context);
    }

    // /user/delete-data DELETE
    if (url.includes('/delete-data') && method === 'DELETE') {
        const error = await runMiddlewares([AuthenticationMiddleware, UserMiddleware.validateDeleteUser], request, context);
        if (error) return error;
        return await userController.deleteUser(request, context);
    }

    // /user/edit-data PUT
    if (url.includes('/edit-data') && method === 'PUT') {
        const body = await request.json();
        context.log('Edit User Request Body:', request.parmas);
        const error = await runMiddlewares([AuthenticationMiddleware, async (req, ctx, next) => UserMiddleware.validateEditUser(body, ctx, next)], request, context);
        if (error) return error;
        return await userController.editUser(body, context);
    }

    // /user/change-password POST
    if (url.includes('/change-password') && method === 'POST') {
        const body = await request.json();
        context.log('Change Password Request Body:', body);
        const error = await runMiddlewares([AuthenticationMiddleware, async (req, ctx, next) => UserMiddleware.validateChangePassword(body, ctx, next)], request, context);
        if (error) return error;
        return await userController.changePassword(body, context);
    }

    // Default: route not found
    return {
        status: 404,
        body: { status: 404, message: 'Route not found.', result: null }
    };
};
