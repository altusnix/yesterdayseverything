"""Write a title, keywords and credit into a saved picture, so Finder, Bridge and Photoshop can search them.

The picture itself is never touched. JPG and PNG only. Any other file, or one that already has its own XMP tags, comes back as it was.
"""
import struct
import zlib
from xml.sax.saxutils import escape

JPG_XMP = b"http://ns.adobe.com/xap/1.0/\x00"
PNG_XMP = b"XML:com.adobe.xmp"
PNG = b"\x89PNG\r\n\x1a\n"


def packet(info):
    def text(v):
        return escape("".join(c for c in str(v or "") if c >= " "))

    def lang(name, v):
        return f'<dc:{name}><rdf:Alt><rdf:li xml:lang="x-default">{text(v)}</rdf:li></rdf:Alt></dc:{name}>' if v else ""

    words = "".join(f"<rdf:li>{text(k)}</rdf:li>" for k in info["keywords"])
    creator = f"<dc:creator><rdf:Seq><rdf:li>{text(info['creator'])}</rdf:li></rdf:Seq></dc:creator>" if info.get("creator") else ""
    source = f"<dc:source>{text(info['source'])}</dc:source>" if info.get("source") else ""
    return ('<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/">'
            '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">'
            f"{lang('title', info.get('title'))}{lang('description', info.get('description'))}{lang('rights', info.get('rights'))}{creator}{source}"
            f"<dc:subject><rdf:Bag>{words}</rdf:Bag></dc:subject></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end=\"w\"?>").encode("utf-8")


def embed(data, info):
    if data[:2] == b"\xff\xd8":
        return into_jpg(data, packet(info))
    if data[:8] == PNG:
        return into_png(data, packet(info))
    return data


def into_jpg(data, xmp):
    at, place = 2, 2
    while True:  # walk the header, up to where the picture starts
        if at + 4 > len(data) or data[at] != 0xFF:
            return data
        kind, size = data[at + 1], struct.unpack(">H", data[at + 2:at + 4])[0]
        if kind == 0xDA:
            break
        if size < 2 or at + 2 + size > len(data):
            return data
        body = data[at + 4:at + 2 + size]
        if kind == 0xE1 and body.startswith(JPG_XMP):
            return data
        at += 2 + size
        if kind == 0xE0 or (kind == 0xE1 and body.startswith(b"Exif")):
            place = at
    body = JPG_XMP + xmp
    if len(body) + 2 > 65535:
        return data
    return data[:place] + b"\xff\xe1" + struct.pack(">H", len(body) + 2) + body + data[place:]


def into_png(data, xmp):
    if len(data) < 45 or data[12:16] != b"IHDR" or PNG_XMP in data:
        return data
    body = b"iTXt" + PNG_XMP + b"\x00\x00\x00\x00\x00" + xmp
    return data[:33] + struct.pack(">I", len(body) - 4) + body + struct.pack(">I", zlib.crc32(body)) + data[33:]
