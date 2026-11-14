import { Request, Response } from 'express';
import { OAuth2Client } from 'google-auth-library';
import User from '../models/User';
import Worker from '../models/Worker';
import Company from '../models/Company';
import { generateToken } from '../utils/jwt';
import { AuthRequest } from '../middleware/auth';

const googleClient = new OAuth2Client(
  process.env.GOOGLE_CLIENT_ID || '845986556720-jflj4h4vb768hfl4qca9st0d37g0lr0c.apps.googleusercontent.com'
);

// Designated Administrator Accounts (Google OAuth & Phone)
export const ADMIN_EMAILS = [
  'sanjayshah910930@gmail.com',
  'rksengineering12@gmail.com',
];

export const ADMIN_PHONES = ['7587736346', '9900000000'];

// @desc    Login User (Phone + DOB)
// @route   POST /api/auth/login
// @access  Public
export const loginUser = async (req: Request, res: Response): Promise<void> => {
  try {
    const { phone, dob } = req.body;

    if (!phone || !dob) {
      res.status(400).json({ success: false, message: 'Please provide phone number and date of birth' });
      return;
    }

    const inputDob = new Date(dob);

    const user = await User.findOne({ phone });
    if (!user) {
      res.status(404).json({ success: false, message: 'User not registered with this phone number' });
      return;
    }

    // Verify DOB matches (day, month, year)
    if (!user.dob) {
      res.status(401).json({ success: false, message: 'Please sign in with Google or update your profile.' });
      return;
    }
    const userDob = new Date(user.dob);
    if (
      userDob.getFullYear() !== inputDob.getFullYear() ||
      userDob.getMonth() !== inputDob.getMonth() ||
      userDob.getDate() !== inputDob.getDate()
    ) {
      res.status(401).json({ success: false, message: 'Date of Birth does not match' });
      return;
    }

    // Auto-grant admin role for designated admin phone numbers
    if (user.phone && ADMIN_PHONES.includes(user.phone) && user.role !== 'admin') {
      user.role = 'admin';
    }

    user.lastLogin = new Date();
    await user.save();

    let profile = null;
    if (user.role === 'worker') {
      profile = await Worker.findOne({ userId: user._id });
    } else if (user.role === 'company') {
      profile = await Company.findOne({ userId: user._id });
    }

    const token = generateToken(user._id.toString(), user.role);

    res.status(200).json({
      success: true,
      token,
      user: {
        _id: user._id,
        phone: user.phone,
        name: user.name,
        role: user.role,
        photo: user.photo,
        gender: user.gender,
        language: user.language,
        isVerified: user.isVerified,
      },
      profile,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: (error as Error).message });
  }
};

// @desc    Register Worker
// @route   POST /api/auth/register-worker
// @access  Public
export const registerWorker = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      phone,
      dob,
      name,
      photo,
      gender,
      aadhaar,
      address,
      district,
      state,
      pinCode,
      primarySkill,
      secondarySkill,
      experienceYears,
      currentCompany,
      expectedSalary,
      availability,
    } = req.body;

    // Check existing
    const existingUser = await User.findOne({ phone });
    if (existingUser) {
      res.status(400).json({ success: false, message: 'Phone number already registered. Please login.' });
      return;
    }

    const user = await User.create({
      phone,
      dob: new Date(dob),
      name,
      photo: photo || '',
      gender: gender || 'male',
      aadhaar: aadhaar || '',
      role: 'worker',
      address: {
        line: address || '',
        district: district || '',
        state: state || '',
        pinCode: pinCode || '',
      },
    });

    const worker = await Worker.create({
      userId: user._id,
      primarySkill: primarySkill || 'General Helper',
      secondarySkill: secondarySkill || '',
      totalExperience: Number(experienceYears) || 0,
      currentCompany: currentCompany || '',
      expectedSalary: Number(expectedSalary) || 0,
      availability: availability || 'immediate',
      profileCompletion: 65,
    });

    const token = generateToken(user._id.toString(), 'worker');

    res.status(201).json({
      success: true,
      token,
      user: {
        _id: user._id,
        phone: user.phone,
        name: user.name,
        role: user.role,
        photo: user.photo,
        gender: user.gender,
        language: user.language,
      },
      profile: worker,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: (error as Error).message });
  }
};

// @desc    Register Company
// @route   POST /api/auth/register-company
// @access  Public
export const registerCompany = async (req: Request, res: Response): Promise<void> => {
  try {
    const { phone, dob, name, companyName, industry, description, logo, gst, address, city, state, pinCode, contactPerson, contactEmail } = req.body;

    const existingUser = await User.findOne({ phone });
    if (existingUser) {
      res.status(400).json({ success: false, message: 'Phone number already registered' });
      return;
    }

    const user = await User.create({
      phone,
      dob: new Date(dob || '1990-01-01'),
      name: name || contactPerson,
      role: 'company',
      address: { line: address, district: city, state, pinCode },
    });

    const company = await Company.create({
      userId: user._id,
      companyName,
      industry: industry || 'Mechanical Industries',
      description: description || '',
      logo: logo || '',
      gst: gst || '',
      address: { line: address, city, state, pinCode },
      contactPerson,
      contactEmail,
    });

    const token = generateToken(user._id.toString(), 'company');

    res.status(201).json({
      success: true,
      token,
      user,
      profile: company,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: (error as Error).message });
  }
};

// @desc    Get Current User Profile
// @route   GET /api/auth/me
// @access  Private
export const getMe = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user;
    let profile = null;

    if (user.role === 'worker') {
      profile = await Worker.findOne({ userId: user._id });
    } else if (user.role === 'company') {
      profile = await Company.findOne({ userId: user._id });
    }

    res.status(200).json({
      success: true,
      user,
      profile,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: (error as Error).message });
  }
};

// @desc    Google OAuth Login / Sign Up
// @route   POST /api/auth/google
// @access  Public
export const googleAuth = async (req: Request, res: Response): Promise<void> => {
  try {
    const { credential, idToken, code, role } = req.body;
    let payload: any = null;

    if (credential || idToken) {
      const ticket = await googleClient.verifyIdToken({
        idToken: credential || idToken,
        audience: process.env.GOOGLE_CLIENT_ID || '845986556720-jflj4h4vb768hfl4qca9st0d37g0lr0c.apps.googleusercontent.com',
      });
      payload = ticket.getPayload();
    } else if (code) {
      const { tokens } = await googleClient.getToken({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID || '845986556720-jflj4h4vb768hfl4qca9st0d37g0lr0c.apps.googleusercontent.com',
        redirect_uri: req.body.redirectUri || 'postmessage',
      });
      if (tokens.id_token) {
        const ticket = await googleClient.verifyIdToken({
          idToken: tokens.id_token,
          audience: process.env.GOOGLE_CLIENT_ID || '845986556720-jflj4h4vb768hfl4qca9st0d37g0lr0c.apps.googleusercontent.com',
        });
        payload = ticket.getPayload();
      }
    }

    if (!payload || !payload.email) {
      res.status(400).json({ success: false, message: 'Google authentication failed: no valid token or email' });
      return;
    }

    const { sub: googleId, email, name, picture } = payload;
    const normalizedEmail = email.toLowerCase();
    const isAdmin = ADMIN_EMAILS.includes(normalizedEmail);

    // Check if user exists by googleId or email
    let user = await User.findOne({
      $or: [{ googleId }, { email: normalizedEmail }],
    });

    let isNewUser = false;

    if (!user) {
      isNewUser = true;
      const assignedRole = isAdmin ? 'admin' : (role === 'company' ? 'company' : 'worker');
      user = new User({
        name: name || (isAdmin ? 'RKS Admin' : 'Google User'),
        email: normalizedEmail,
        googleId,
        photo: picture || '',
        role: assignedRole,
        isVerified: true,
        isActive: true,
        lastLogin: new Date(),
      });
      await user.save();

      if (assignedRole === 'worker') {
        await Worker.create({
          userId: user._id,
          primarySkill: 'General Worker',
          skills: [{ name: 'General Support', level: 'intermediate' }],
          experience: [],
          totalExperience: 0,
          availability: 'immediate',
          profileCompletion: 30,
        });
      } else if (assignedRole === 'company') {
        await Company.create({
          userId: user._id,
          companyName: name || 'Company',
          industry: 'Industrial & Manufacturing',
          contactPerson: name || 'Authorized Representative',
          contactEmail: normalizedEmail,
        });
      }
    } else {
      let updated = false;
      if (isAdmin && user.role !== 'admin') {
        user.role = 'admin';
        updated = true;
      }
      if (!user.googleId) {
        user.googleId = googleId;
        updated = true;
      }
      if (!user.photo && picture) {
        user.photo = picture;
        updated = true;
      }
      user.lastLogin = new Date();
      await user.save();
    }

    let profile = null;
    if (user.role === 'worker') {
      profile = await Worker.findOne({ userId: user._id });
      if (!profile) {
        profile = await Worker.create({
          userId: user._id,
          primarySkill: 'General Worker',
          skills: [{ name: 'General Support', level: 'intermediate' }],
          experience: [],
          totalExperience: 0,
          availability: 'immediate',
          profileCompletion: 30,
        });
      }
    } else if (user.role === 'company') {
      profile = await Company.findOne({ userId: user._id });
      if (!profile) {
        profile = await Company.create({
          userId: user._id,
          companyName: user.name || 'Company',
          industry: 'Industrial & Manufacturing',
          contactPerson: user.name || 'Authorized Representative',
          contactEmail: normalizedEmail,
        });
      }
    }

    const token = generateToken(user._id.toString(), user.role);

    res.status(200).json({
      success: true,
      isNewUser,
      message: isNewUser ? 'User registered and authenticated successfully' : 'Login successful',
      token,
      user: {
        _id: user._id,
        phone: user.phone,
        email: user.email,
        name: user.name,
        role: user.role,
        photo: user.photo,
        gender: user.gender,
        language: user.language,
        isVerified: user.isVerified,
      },
      profile,
    });
  } catch (error) {
    res.status(401).json({ success: false, message: (error as Error).message });
  }
};
