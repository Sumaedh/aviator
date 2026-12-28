#!/bin/bash
# usage: push.sh "commit message" — copies the working source into the repo clone, commits and pushes to main (GitHub Pages serves main)
set -e
cd /home/claude/aviator
cp /home/claude/Aviator/*.js /home/claude/Aviator/index.html /home/claude/Aviator/CLAUDE.md . && mkdir -p tests assets tools && cp /home/claude/Aviator/tests/*.mjs /home/claude/Aviator/tests/*.py tests/ && cp -r /home/claude/Aviator/assets/. assets/ && cp /home/claude/Aviator/tools/* tools/ && touch .nojekyll && sed -i "s/?v=dev/?v=$(date +%s)/g" index.html
git add -A
git -c user.name="Sumaedh" -c user.email="Sumaedh@users.noreply.github.com" commit -qm "$1" || echo "nothing to commit"
git push -u origin HEAD 2>&1 | tail -3
git log --oneline | head -2
