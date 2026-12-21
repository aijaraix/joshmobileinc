import test from 'node:test';
import assert from 'node:assert/strict';
import {sameOrigin,guard} from '../lib/auth.mjs';

const withEnv=(value,fn)=>{
 const prior=process.env.VERCEL_ENV;
 if(value===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=value;
 try{return fn();}finally{if(prior===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=prior;}
};
const request=(origin,host='joshmobileinc.vercel.app',forwardedHost)=>({headers:{origin,host,...(forwardedHost?{'x-forwarded-host':forwardedHost}:{})}});

test('production site origins remain allowed',()=>withEnv('production',()=>{
 assert.equal(sameOrigin(request('https://joshmobileinc.com')),true);
 assert.equal(sameOrigin(request('https://www.joshmobileinc.com')),true);
 assert.equal(sameOrigin(request('https://joshmobileinc-git-fix-branch.vercel.app','joshmobileinc-git-fix-branch.vercel.app')),false);
 assert.equal(sameOrigin(request('https://attacker.example','attacker.example')),false);
}));

test('matching Josh Mobile preview origin is allowed only in preview environment',()=>withEnv('preview',()=>{
 assert.equal(sameOrigin(request('https://joshmobileinc-git-fix-branch.vercel.app','joshmobileinc-git-fix-branch.vercel.app')),true);
 assert.equal(sameOrigin(request('https://joshmobileinc-pr-35.vercel.app','irrelevant-host','joshmobileinc-pr-35.vercel.app')),true);
 assert.equal(sameOrigin(request('https://joshmobileinc-git-fix-branch.vercel.app','joshmobileinc-other-branch.vercel.app')),false);
}));

test('preview origin rejects other Vercel projects, HTTP, and arbitrary origins',()=>withEnv('preview',()=>{
 assert.equal(sameOrigin(request('https://other-project.vercel.app','other-project.vercel.app')),false);
 assert.equal(sameOrigin(request('http://joshmobileinc-git-fix-branch.vercel.app','joshmobileinc-git-fix-branch.vercel.app')),false);
 assert.equal(sameOrigin(request('https://attacker.example','attacker.example')),false);
 assert.equal(sameOrigin(request('https://joshmobileinc-git-fix-branch.vercel.app/','joshmobileinc-git-fix-branch.vercel.app')),false);
}));

test('preview origin rejects production environment and guard still requires JSON',()=>{
 assert.equal(withEnv('production',()=>sameOrigin(request('https://joshmobileinc-git-fix-branch.vercel.app','joshmobileinc-git-fix-branch.vercel.app'))),false);
 const res={setHeader(){}};
 assert.doesNotThrow(()=>withEnv('preview',()=>guard({method:'POST',headers:{origin:'https://joshmobileinc-git-fix-branch.vercel.app',host:'joshmobileinc-git-fix-branch.vercel.app','content-type':'application/json; charset=utf-8'}},res)));
 assert.throws(()=>withEnv('preview',()=>guard({method:'POST',headers:{origin:'https://joshmobileinc-git-fix-branch.vercel.app',host:'joshmobileinc-git-fix-branch.vercel.app','content-type':'text/plain'}},res)),error=>error.status===403);
});
