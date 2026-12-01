import { Router, Request, Response, NextFunction } from 'express';
import { authService } from '../services/auth.service';
import { authMiddleware } from '../middleware/authMiddleware';

const router = Router();

router.post('/login', (req: Request, res: Response, next: NextFunction) => {
  try {
    const { username, password } = req.body || {};
    if (typeof password !== 'string' || password.length === 0) {
      return res.status(400).json({ error: 'Password is required' });
    }

    const result = authService.login(typeof username === 'string' ? username : undefined, password);
    if (!result) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    return res.json(result);
  } catch (error) {
    next(error);
  }
});

router.get('/me', authMiddleware, (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = authService.getUserById(req.user!.id);
    if (!user) {
      return res.status(401).json({ error: 'User not found' });
    }
    return res.json({ user });
  } catch (error) {
    next(error);
  }
});

export default router;
