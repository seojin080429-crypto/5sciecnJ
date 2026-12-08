// 새 JWT_SECRET 과, 그걸로 서명한 공개 키(anon)를 만들어 보여 줘요.
//   node keys.mjs            → 새 비밀값 3개 + anon 키
//   JWT_SECRET=... node keys.mjs → 그 비밀값의 anon 키만
import { randomBytes } from 'node:crypto';
import { signJwt } from './server.mjs';
const fresh = !process.env.JWT_SECRET;
const secret = process.env.JWT_SECRET || randomBytes(32).toString('base64url');
const anon = signJwt({ role: 'anon', iss: '5cience', iat: 1765152000, exp: 2080512000 }, secret);
if (fresh) {
  console.log('JWT_SECRET=' + secret);
  console.log('AUTHENTICATOR_PASSWORD=' + randomBytes(24).toString('base64url'));
  console.log('AUTH_DB_PASSWORD=' + randomBytes(24).toString('base64url'));
}
console.log('ANON_KEY=' + anon + '   # 화면·앱에 넣는 공개 키');
