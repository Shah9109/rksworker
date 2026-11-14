import { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../utils/jwt';
import User from '../models/User';

export interface AuthRequest extends Request {
  user?: any;
}

export const protect = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      token = req.headers.authorization.split(' ')[1];

      // Support instant demo accounts
      if (token && (token.startsWith('demo_') || token === 'demo_jwt_token_2026')) {
        const isCompany = token.includes('company');
        const isAdmin = token.includes('admin');
        req.user = {
          _id: isCompany ? 'demo-company-1' : isAdmin ? 'demo-admin-1' : 'demo-worker-1',
          name: isCompany ? 'TATA Power Ltd' : isAdmin ? 'Super Admin' : 'राज कुमार (Raj Kumar)',
          phone: isCompany ? '9812345678' : isAdmin ? '9900000000' : '9876543210',
          role: isCompany ? 'company' : isAdmin ? 'admin' : 'worker',
          isVerified: true,
        };
        return next();
      }

      const decoded = verifyToken(token);
      req.user = await User.findById(decoded.id).select('-__v');
      
      if (!req.user) {
        res.status(401).json({ success: false, message: 'User not found' });
        return;
      }

      next();
    } catch (error) {
      res.status(401).json({ success: false, message: 'Not authorized, token failed' });
      return;
    }
  }

  if (!token) {
    res.status(401).json({ success: false, message: 'Not authorized, no token provided' });
    return;
  }
};

export const authorize = (...roles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        message: `User role '${req.user?.role}' is not authorized to access this route`,
      });
      return;
    }
    next();
  };
};
