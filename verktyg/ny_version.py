"""Höjer versionsnumret i sw.js och app.js och sätter dagens datum. Kör före varje publicering.
Vägrar om det finns möjliga dubbletter som ingen har granskat.
Kör: python3 verktyg/ny_version.py"""
import datetime
import os
import re
import subprocess
import sys
import zoneinfo

ROT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
MAN = "januari februari mars april maj juni juli augusti september oktober november december".split()


def byt(fil, *par):
    vag = os.path.join(ROT, fil)
    t = open(vag).read()
    for monster, nytt in par:
        t, n = re.subn(monster, nytt, t)
        assert n == 1, f"{fil}: {monster} finns {n} gånger"
    open(vag, "w").write(t)


if subprocess.run([sys.executable, os.path.join(ROT, "verktyg", "dubbletter.py")]).returncode:
    sys.exit("Granska paren först, se verktyg/dubbletter.py")
nr = int(re.search(r'CACHE = "smultron-v(\d+)"', open(os.path.join(ROT, "sw.js")).read())[1]) + 1
d = datetime.datetime.now(zoneinfo.ZoneInfo("Europe/Stockholm"))
byt("app.js", (r'const VERSION = "\d+"', f'const VERSION = "{nr}"'), (r'const UPPDATERAD = "[^"]*"', f'const UPPDATERAD = "{d.day} {MAN[d.month - 1]} {d.year}"'))
byt("sw.js", (r'CACHE = "smultron-v\d+"', f'CACHE = "smultron-v{nr}"'))
print("Version", nr)
