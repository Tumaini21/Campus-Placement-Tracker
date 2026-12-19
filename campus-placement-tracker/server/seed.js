import mongoose from 'mongoose';
import { hashPassword } from './auth.js';
import { Drive, User } from './models.js';
import { credentials } from './validation.js';

async function ensureUser(name, email, password, role, profile) {
  const input = credentials({ email, password }, true);
  const current = await User.findOne({ email: input.email });
  if (current) {
    if (current.role !== role) throw new Error('Choose a different email for the ' + role + ' account.');
    return;
  }
  await User.create({ name, email: input.email, passwordHash: await hashPassword(input.password), role, profile });
}

async function seed() {
  if (!process.env.MONGO_URI) throw new Error('Set MONGO_URI before seeding.');
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 8000 });
  await User.init();
  await ensureUser('Placement Office', process.env.COORDINATOR_EMAIL, process.env.COORDINATOR_PASSWORD, 'coordinator');
  console.log('Coordinator account is ready.');
  if (process.argv.includes('--coordinator-only')) return;

  const year = new Date().getFullYear() + 1;
  await ensureUser('Demo Student', process.env.DEMO_STUDENT_EMAIL, process.env.DEMO_STUDENT_PASSWORD, 'student',
    { department: 'IT', graduationYear: year, cgpa: 8.2, backlogs: 0 });

  const examples = [
    ['Northstar Labs', 'Graduate Software Engineer', 'Pune', '₹8–10 LPA', 'Full-time', 7, 10,
      'Work with a product engineering team on web services, dashboards, and test automation.'],
    ['Fieldnote Analytics', 'Data Analyst Intern', 'Mumbai', '₹25,000 / month', 'Internship', 6.5, 16,
      'Help the analytics team prepare datasets and build reports for product decisions.'],
    ['Juniper Systems', 'Platform Engineering Trainee', 'Bengaluru', '₹7–9 LPA', 'Internship + PPO', 9, 24,
      'Support internal platform tooling and learn how to monitor service performance.'],
  ];
  for (const [company, title, location, compensation, employmentType, minCgpa, daysAway, description] of examples) {
    await Drive.updateOne({ company, title }, { $setOnInsert: {
      company, title, location, compensation, employmentType, minCgpa, description,
      departments: ['IT', 'Computer Engineering', 'EXTC'], graduationYear: year, maxBacklogs: 0,
      deadline: new Date(Date.now() + daysAway * 86_400_000), status: 'open',
    } }, { upsert: true, timestamps: false, setDefaultsOnInsert: true });
  }
  console.log('Demo student and three sample drives are ready. Existing data and passwords were preserved.');
}

try {
  await seed();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
