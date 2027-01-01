# renders the lines of queue.txt one after another at low priority: tag script args
while [ ! -e STOP ]; do
  L=$(grep -v '^#' queue.txt | while read -r t s a; do [ -e out/$t/done ] || { echo "$t $s $a"; break; }; done)
  [ -z "$L" ] && { sleep 20; [ -e END ] && break; continue; }
  read -r t s a <<< "$L"; mkdir -p out/$t
  if eval nice -n 19 python3 $s tag=$t w=1600 spp=8 all=1 $a >> out/$t/log 2>&1; then touch out/$t/done; else echo "failed $t" >> queue.log; sleep 5; fi
done
