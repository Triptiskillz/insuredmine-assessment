import mongoose from 'mongoose';
import { MAX_MESSAGE_LENGTH } from '../lib/schedule.js';

const { Schema, model } = mongoose;
const { ObjectId } = Schema.Types;
const options = { timestamps: true, versionKey: false };
const requiredString = { type: String, required: true, trim: true };
const ref = (name) => ({ type: ObjectId, ref: name, required: true });

export const Agent = model('Agent', new Schema({ name: { ...requiredString, unique: true } }, options));

const userSchema = new Schema({
  firstName: requiredString,
  dob: { type: Date, default: null },
  address: String,
  phone: String,
  state: String,
  zip: String,
  email: { type: String, default: null },
  gender: String,
  userType: String,
}, options);
// Emails are shared between people in the source data, so email alone cannot be unique.
userSchema.index({ firstName: 1, email: 1, dob: 1 }, { unique: true });
export const User = model('User', userSchema);

const accountSchema = new Schema({ name: requiredString, userId: ref('User') }, options);
accountSchema.index({ name: 1, userId: 1 }, { unique: true });
export const Account = model('Account', accountSchema);

export const Category = model(
  'Category',
  new Schema({ categoryName: { ...requiredString, unique: true } }, options),
  'policy_categories',
);

export const Carrier = model(
  'Carrier',
  new Schema({ companyName: { ...requiredString, unique: true } }, options),
  'policy_carriers',
);

export const Policy = model('Policy', new Schema({
  policyNumber: { ...requiredString, unique: true },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  categoryId: ref('Category'),
  companyId: ref('Carrier'),
  userId: { ...ref('User'), index: true },
  agentId: ref('Agent'),
  accountId: ref('Account'),
}, options));

// Messages waiting for their time. The text only reaches `messages` when it is due.
const scheduledSchema = new Schema({
  message: { ...requiredString, maxlength: MAX_MESSAGE_LENGTH },
  scheduledFor: { type: Date, required: true },
}, options);
scheduledSchema.index({ scheduledFor: 1 });
export const ScheduledMessage = model('ScheduledMessage', scheduledSchema, 'scheduled_messages');

const messageSchema = new Schema({
  message: requiredString,
  scheduledFor: { type: Date, required: true },
  insertedAt: { type: Date, required: true },
}, { versionKey: false });
messageSchema.index({ insertedAt: -1 });
export const Message = model('Message', messageSchema);

export const allModels = [Agent, User, Account, Category, Carrier, Policy, ScheduledMessage, Message];
