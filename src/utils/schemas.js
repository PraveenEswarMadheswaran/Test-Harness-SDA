'use strict';

/** Request schemas consumed by the validate() middleware. See utils/validator.js for rule syntax. */

const TASK_STATUSES = Object.freeze(['todo', 'in_progress', 'done']);
const TASK_PRIORITIES = Object.freeze(['low', 'medium', 'high']);

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const register = {
  email: {
    type: 'string', required: true, trim: true, maxLength: 254,
    pattern: EMAIL_PATTERN, patternMessage: 'must be a valid email address',
  },
  // bcrypt only uses the first 72 bytes of a password, so cap the length there.
  password: { type: 'string', required: true, minLength: 8, maxLength: 72 },
  name: { type: 'string', required: true, trim: true, minLength: 1, maxLength: 100 },
};

const login = {
  email: { type: 'string', required: true, trim: true, minLength: 1 },
  password: { type: 'string', required: true, minLength: 1 },
};

// Used for create, and with { partial: true } for updates.
const project = {
  name: { type: 'string', required: true, trim: true, minLength: 1, maxLength: 100 },
  description: { type: 'string', trim: true, maxLength: 1000, default: '' },
};

const addMember = {
  userId: { type: 'string', required: true, trim: true, minLength: 1 },
};

// Used for create, and with { partial: true } for updates.
const task = {
  title: { type: 'string', required: true, trim: true, minLength: 1, maxLength: 200 },
  description: { type: 'string', trim: true, maxLength: 2000, default: '' },
  status: { type: 'string', enum: TASK_STATUSES, default: 'todo' },
  priority: { type: 'string', enum: TASK_PRIORITIES, default: 'medium' },
  dueDate: { type: 'date', nullable: true, default: null },
  assigneeId: { type: 'string', nullable: true, default: null },
};

const taskQuery = {
  status: { type: 'string', enum: TASK_STATUSES },
  priority: { type: 'string', enum: TASK_PRIORITIES },
};

const assignTask = {
  // null unassigns the task.
  assigneeId: { type: 'string', required: true, nullable: true },
};

const comment = {
  body: { type: 'string', required: true, trim: true, minLength: 1, maxLength: 2000 },
};

module.exports = {
  TASK_STATUSES,
  TASK_PRIORITIES,
  register,
  login,
  project,
  addMember,
  task,
  taskQuery,
  assignTask,
  comment,
};
