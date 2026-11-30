import {playerResponse,currentPlayerUser} from "../_player-session.js";

export async function onRequestGet({request, env}) {
    const user = await currentPlayerUser(request,env);
    if (!user) return playerResponse({authenticated: false}, 401);

    return playerResponse({
        authenticated: true, username: user.username, userId: user.id, data: user.save_data
    });
}
