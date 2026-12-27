from .server import local_server

if __name__ == "__main__":
    with local_server() as (server, sock):
        server.run(sockets=[sock])
