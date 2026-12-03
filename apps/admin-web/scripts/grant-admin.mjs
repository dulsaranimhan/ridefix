import { createClient } from '@supabase/supabase-js';

const [email] = process.argv.slice(2);
const supabaseUrl = process.env.SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;

if (!email || !supabaseUrl || !secretKey) {
  console.error('Usage: node --env-file=.env apps/admin-web/scripts/grant-admin.mjs <admin-email>');
  console.error('Set SUPABASE_URL and SUPABASE_SECRET_KEY in the ignored root .env first.');
  process.exit(2);
}

const supabase = createClient(supabaseUrl, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data, error } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
if (error) {
  console.error(`Could not list Supabase Auth users: ${error.message}`);
  process.exit(1);
}

const user = data.users.find((candidate) => candidate.email?.toLowerCase() === email.toLowerCase());
if (!user) {
  console.error(`No Supabase Auth user found for ${email}. Create the account first.`);
  process.exit(1);
}

const { error: updateError } = await supabase.auth.admin.updateUserById(user.id, {
  app_metadata: { ...user.app_metadata, role: 'admin' },
});
if (updateError) {
  console.error(`Could not grant the admin role: ${updateError.message}`);
  process.exit(1);
}

console.log(`Admin role granted to ${email}. Sign out and sign back in to refresh the role claim.`);
