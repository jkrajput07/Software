from datetime import datetime,timezone
import hashlib
import io
import json
import os
import pytest
from cryptography.exceptions import InvalidTag
from backend.vault_crypto import seal,wrapping_key
from scripts.backup import MAGIC,STREAM_MAGIC,read_archive,write_record


def test_legacy_backup_can_be_read(tmp_path):
    phrase="synthetic backup phrase"
    salt=os.urandom(16)
    dump=b"PGDMPsynthetic"
    manifest=dict(format=1,database="devvault_test",created=datetime.now(timezone.utc).isoformat(),
                  size=len(dump),sha256=hashlib.sha256(dump).hexdigest())
    header=json.dumps(manifest).encode()
    path=tmp_path/"legacy.dvb"
    path.write_bytes(MAGIC+salt+seal(wrapping_key(phrase,salt),len(header).to_bytes(4,"big")+header+dump,MAGIC+salt))
    output=io.BytesIO()
    assert read_archive(path,phrase,output)==manifest
    assert output.getvalue()==dump


def test_stream_rejects_missing_footer_and_reordered_blocks(tmp_path):
    phrase="synthetic backup phrase"
    salt=os.urandom(16)
    key=wrapping_key(phrase,salt)
    blocks=[]
    for index,chunk in enumerate((b"PGDMPsynthetic",b"second block")):
        frame=io.BytesIO()
        write_record(frame,key,salt,index,b"D",chunk)
        blocks.append(frame.getvalue())
    path=tmp_path/"incomplete.dvb"
    path.write_bytes(STREAM_MAGIC+salt+b"".join(blocks))
    with pytest.raises(ValueError,match="record"):
        read_archive(path,phrase)
    path.write_bytes(STREAM_MAGIC+salt+b"".join(reversed(blocks)))
    with pytest.raises(InvalidTag):
        read_archive(path,phrase)


def test_stream_verifier_memory_stays_below_archive_size(tmp_path):
    import tracemalloc
    from scripts.backup import CHUNK
    phrase="synthetic memory check"
    salt=os.urandom(16)
    key=wrapping_key(phrase,salt)
    data=b"PGDMP"+bytes(CHUNK-5)
    path=tmp_path/"large.dvb"
    digest=hashlib.sha256()
    with path.open("wb") as out:
        out.write(STREAM_MAGIC+salt)
        for i in range(32):
            write_record(out,key,salt,i,b"D",data)
            digest.update(data)
        manifest=dict(format=2,database="devvault_test",size=CHUNK*32,sha256=digest.hexdigest())
        write_record(out,key,salt,32,b"M",json.dumps(manifest).encode())
    tracemalloc.start()
    try:
        assert read_archive(path,phrase)==manifest
        peak=tracemalloc.get_traced_memory()[1]
    finally:
        tracemalloc.stop()
    assert peak<CHUNK*10
