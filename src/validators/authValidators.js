'use strict';

const { z, trimmed, optionalText, currency } = require('./common');

const email = z
  .string({ message: 'Email is required' })
  .trim()
  .toLowerCase()
  .pipe(z.email({ message: 'Enter a valid email address' }))
  .refine((v) => v.length <= 255, 'Email is too long');

const password = z
  .string({ message: 'Password is required' })
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must contain at least one letter')
  .regex(/\d/, 'Password must contain at least one number');

const register = z.object({
  fullName: trimmed(2, 100, 'Full name'),
  email,
  password,
});

const login = z.object({
  email,
  password: z.string({ message: 'Password is required' }).min(1, 'Password is required').max(72),
});

const updateProfile = z
  .object({
    fullName: trimmed(2, 100, 'Full name').optional(),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number')
      .nullable()
      .optional()
      .or(z.literal('').transform(() => null)),
    country: optionalText(80),
    bio: optionalText(500),
    avatarUrl: z.url({ message: 'Must be a valid URL' }).max(500).nullable().optional(),
    preferredCurrency: currency.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update');

const changePassword = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: password,
});

module.exports = { register, login, updateProfile, changePassword, password, email };
