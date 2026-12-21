// The deployed entry of priority-sync. The server itself is main.ts (with core.js next to it), loaded from GitHub
// at a pinned commit — so a deploy sends only this file. To ship a server change: push, put the new commit
// below, check the raw URL answers 200, deploy this file (verify_jwt false), commit.
import 'https://raw.githubusercontent.com/orrg1/Doron-Gates-Sells/c280d2d9095290df75c9f74671855b7377d5d3f1/supabase/functions/priority-sync/main.ts';
