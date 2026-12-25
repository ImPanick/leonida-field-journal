import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';

const git=(...args)=>execFileSync('git',args,{maxBuffer:64*1024*1024});
const forbidden=/(^|\/)(\.development|node_modules|artifacts|test-results|playwright-report|\.git|\.env(?:\.[^/]*)?)(\/|$)|\.(zip|bundle|patch|sqlite|db|pem|key)$|^game\/.*\/(?:journal[^/]*|export-session|study|overlay)\.json$/i;
const allowed=/^(assets\/(?:banner|status|runtime|sdk)\.svg$|game\/|src\/|scripts\/|tests\/|docs\/|\.githooks\/|\.github\/workflows\/|\.gitignore$|\.gitattributes$|index\.html$|icon\.svg$|manifest\.webmanifest$|sw\.js$|package(?:-lock)?\.json$|README\.md$|LICENSE$|INSTALL\.md$|NOTICE\.md$|LICENSES\/CC-BY-4\.0\.txt$)/;
const marker=Buffer.from(['PRIVATE','DEVELOPMENT','ONLY'].join('_'));
const signatures=[
 ['private-key',/-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/],
 ['github-token',/\bgh[pousr]_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{30,}\b/],
 ['aws-access-key',/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
 ['credential-url',/https?:\/\/[^\s/:@]+:[^\s/@]+@/],
];
const commits=git('rev-list','--all').toString().trim().split('\n').filter(Boolean),blobs=new Map();
for(const commit of commits){
 const records=git('ls-tree','-r','-z',commit).toString().split('\0').filter(Boolean);
 for(const record of records){const [header,path]=record.split('\t');if(!path)throw new Error('Invalid tree entry.');if(forbidden.test(path)||!allowed.test(path))throw new Error(`Disallowed historical path: ${commit.slice(0,12)}:${path}`);const [mode,type,oid]=header.split(' ');if(type!=='blob'||mode==='120000'||mode==='160000')throw new Error(`Unsupported public tree entry: ${path}`);if(!blobs.has(oid))blobs.set(oid,path);}
}
for(const [oid,path]of blobs){const data=git('cat-file','blob',oid);if(data.length>2_000_000)throw new Error(`Unexpected large source blob: ${path}`);if(data.includes(marker))throw new Error(`Private document marker in history: ${path}`);const source=data.toString('utf8');for(const [name,pattern]of signatures)if(pattern.test(source))throw new Error(`Potential ${name} in history: ${path}; matched content withheld.`);}
const license=readFileSync('LICENSE','utf8');if(!license.startsWith('MIT License\n')||!license.includes('Permission is hereby granted, free of charge'))throw new Error('Expected standard MIT license.');
console.log(JSON.stringify({commits:commits.length,uniqueBlobs:blobs.size,historicalPathsAllowed:true,privateContentAbsent:true,credentialSignaturesAbsent:true,license:'MIT'}));
