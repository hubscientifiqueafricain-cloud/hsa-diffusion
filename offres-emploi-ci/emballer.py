#!/usr/bin/env python3
"""Emballe un lot JSON dans une image PNG 1x1 (bloc tEXt « lot » = base64 du JSON compressé gzip).
Le bac à sable Wix ne lit que les fichiers servis par static.wixstatic.com/media : c'est le seul moyen
de lui passer un gros lot sans le recopier dans le code.
Usage : emballer.py lot.json lot.png"""
import base64, gzip, struct, sys, zlib

def bloc(typ, data):
    return struct.pack(">I", len(data)) + typ + data + struct.pack(">I", zlib.crc32(typ + data) & 0xffffffff)

src, dst = sys.argv[1], sys.argv[2]
charge = base64.b64encode(gzip.compress(open(src, "rb").read(), 9))
ihdr = struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0)
idat = zlib.compress(b"\x00\xff\xff\xff")
png = b"\x89PNG\r\n\x1a\n" + bloc(b"IHDR", ihdr) + bloc(b"tEXt", b"lot\x00" + charge) + bloc(b"IDAT", idat) + bloc(b"IEND", b"")
open(dst, "wb").write(png)
print(f"{len(png)} octets")
