// Email domain typo suggestions (2027-01-01): catch ickoud-style
// sign-up typos, never touch correct or custom domains.
import assert from 'node:assert';
import { compileLibs } from './_compile.mjs';
const load = compileLibs(['emailTypo.ts']);
const { suggestEmailCorrection } = await load('emailTypo.js');

const fixes = [
  ['kefilippo@ickoud.com', 'kefilippo@icloud.com'],
  ['amy@icluod.com', 'amy@icloud.com'],
  ['amy@gmial.com', 'amy@gmail.com'],
  ['amy@gmal.com', 'amy@gmail.com'],
  ['amy@gamil.com', 'amy@gmail.com'],
  ['amy@gmail.con', 'amy@gmail.com'],
  ['amy@gmail.co', 'amy@gmail.com'],
  ['amy@gmaill.com', 'amy@gmail.com'],
  ['amy@yaho.com', 'amy@yahoo.com'],
  ['amy@yahooo.com', 'amy@yahoo.com'],
  ['amy@yahho.com', 'amy@yahoo.com'],
  ['amy@hotmial.com', 'amy@hotmail.com'],
  ['amy@hotmal.com', 'amy@hotmail.com'],
  ['amy@outlok.com', 'amy@outlook.com'],
  ['amy@outloook.com', 'amy@outlook.com'],
  ['amy@aool.com', 'amy@aol.com'],
  ['amy@aol.con', 'amy@aol.com'],
  ['amy@yahoo.cmo', 'amy@yahoo.com'],
  ['amy@icloud.ocm', 'amy@icloud.com'],
  ['Amy.Smith@GMial.com', 'Amy.Smith@gmail.com'],
  ['amy@gnail.com', 'amy@gmail.com'],
  ['amy@iclouud.com', 'amy@icloud.com'],
];
for (const [input, want] of fixes) {
  assert.equal(suggestEmailCorrection(input), want, `${input} -> ${want}`);
}

const untouched = [
  // Correct providers, including regional variants
  'amy@gmail.com', 'amy@icloud.com', 'amy@yahoo.com', 'amy@hotmail.com',
  'amy@outlook.com', 'amy@aol.com', 'amy@live.com', 'amy@msn.com',
  'amy@me.com', 'amy@mac.com', 'amy@proton.me', 'amy@gmx.com',
  'amy@yahoo.co.uk', 'amy@hotmail.co.uk', 'amy@googlemail.com',
  'amy@sbcglobal.net', 'amy@comcast.net',
  // Custom domains from the real user list — never suggest
  'brandon@texasfamilyranch.com', 'jarmstrong@tnt-build.com',
  'rebekah@newman.us.com', 'tjp@myfavoritechicken.com',
  'support@upswingtx.com', 'owner@upswingtx.com',
  'amy@somebakery.com', 'amy@familykitchen.org',
  // Not emails / incomplete — no suggestion, no crash
  '', 'amy', 'amy@', '@gmail.com', 'amy@gmail', 'amy @gmial.com',
  'amy@gmial', 'not-an-email',
];
for (const input of untouched) {
  assert.equal(suggestEmailCorrection(input), null, `${input} untouched`);
}

console.log('test-email-typo: ok');
