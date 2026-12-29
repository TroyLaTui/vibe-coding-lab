import { Router } from 'express';
import { AuthController } from '../controllers/authController';
import { UserRepository } from '../repositories/userRepository';
import { AuthService } from '../services/authService';
import { requireAuth } from '../middleware/requireAuth';
import { createAuthRateLimiter } from '../middleware/rateLimit';

const router = Router();
const authController = new AuthController(new AuthService(new UserRepository()));

const authLimiter = createAuthRateLimiter();

router.post('/register', authLimiter, authController.register);
router.post('/login', authLimiter, authController.login);
router.post('/google', authLimiter, authController.googleLogin);
router.post('/logout', authController.logout);
router.get('/me', requireAuth, authController.getMe);

export default router;
