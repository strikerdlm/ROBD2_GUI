import argparse

from .server import local_server

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Local ROBD2 recorder")
    parser.add_argument("--recover", metavar="SNAPSHOT_ID",
                        help="Restore an encrypted snapshot before startup. Keep the previous database separately.")
    with local_server(recover=parser.parse_args().recover) as (server, sock):
        server.run(sockets=[sock])
