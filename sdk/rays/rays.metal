#include <metal_stdlib>
#include <metal_math>
#include <metal_texture>
using namespace metal;

            raytracing::intersection_params _slang_ray_flags_to_intersection_params(uint flags){
                raytracing::intersection_params params;
                if (flags & 0x01) /* RAY_FLAG_FORCE_OPAQUE */
                    params.force_opacity(raytracing::forced_opacity::opaque);
                if (flags & 0x02) /* RAY_FLAG_FORCE_NON_OPAQUE */
                    params.force_opacity(raytracing::forced_opacity::non_opaque);
                if (flags & 0x10) /* RAY_FLAG_CULL_BACK_FACING_TRIANGLES */
                    params.set_triangle_cull_mode(raytracing::triangle_cull_mode::back);
                if (flags & 0x20) /* RAY_FLAG_CULL_FRONT_FACING_TRIANGLES */
                    params.set_triangle_cull_mode(raytracing::triangle_cull_mode::front);
                if (flags & 0x40) /* RAY_FLAG_CULL_OPAQUE */
                    params.set_opacity_cull_mode(raytracing::opacity_cull_mode::opaque);
                if (flags & 0x80) /* RAY_FLAG_CULL_NON_OPAQUE */
                    params.set_opacity_cull_mode(raytracing::opacity_cull_mode::non_opaque);
                if (flags & 0x100) /* RAY_FLAG_SKIP_TRIANGLES */
                    params.set_geometry_cull_mode(raytracing::geometry_cull_mode::triangle);
                if (flags & 0x200) /* RAY_FLAG_SKIP_PROCEDURAL_PRIMITIVES */
                    params.set_geometry_cull_mode(raytracing::geometry_cull_mode::bounding_box);
                return params;
            }
        

                uint _slang_committed_intersection_type_to_uint(raytracing::intersection_type type){
                    switch(type){
                        case raytracing::intersection_type::none:
                            return 0; /* COMMITTED_NOTHING */
                        case raytracing::intersection_type::triangle:
                            return 1; /* COMMITTED_TRIANGLE_HIT */
                        case raytracing::intersection_type::bounding_box:
                            return 2; /* COMMITTED_PROCEDURAL_PRIMITIVE_HIT */
                        default:
                            return 0xFFFFFFFF; // Invalid value to indicate error case, should never be returned by the API
                    }
                }
            
uint2 f32tof16_0(float2 value_0)
{
    thread uint2 result_0;
    result_0.x = (uint(as_type<ushort>((half)((value_0[int(0)])))));
    result_0.y = (uint(as_type<ushort>((half)((value_0[int(1)])))));
    return result_0;
}

uint4 f32tof16_1(float4 value_1)
{
    thread uint4 result_1;
    result_1.x = (uint(as_type<ushort>((half)((value_1[int(0)])))));
    result_1.y = (uint(as_type<ushort>((half)((value_1[int(1)])))));
    result_1.z = (uint(as_type<ushort>((half)((value_1[int(2)])))));
    result_1.w = (uint(as_type<ushort>((half)((value_1[int(3)])))));
    return result_1;
}

uint pcg_0(uint v_0)
{
    uint s_0 = v_0 * 747796405U + 2891336453U;
    uint w_0 = ((s_0 >> ((s_0 >> 28U) + 4U)) ^ s_0) * 277803737U;
    return (w_0 >> 22U) ^ w_0;
}

struct Seen_0
{
    float3 light_0;
    float3 ink_0;
    float3 n_0;
    float far_0;
    uint thing_0;
    float2 moved_0;
};

Seen_0 Seen_x24init_0(float3 light_1, float3 ink_1, float3 n_1, float far_1, uint thing_1, float2 moved_1)
{
    thread Seen_0 _S1;
    (&_S1)->light_0 = light_1;
    (&_S1)->ink_0 = ink_1;
    (&_S1)->n_0 = n_1;
    (&_S1)->far_0 = far_1;
    (&_S1)->thing_0 = thing_1;
    (&_S1)->moved_0 = moved_1;
    return _S1;
}

struct Eye_0
{
    float4 x_0;
    float4 y_0;
    float4 z_0;
    float4 p_0;
};

struct Job_0
{
    Eye_0 now_0;
    Eye_0 was_0;
    float4 sky_0;
    float4 ground_0;
    float4 up_0;
    uint w_1;
    uint h_0;
    uint paths_0;
    uint seed_0;
    uint lamps_0;
    uint bounces_0;
    uint step_0;
    uint first_0;
};

struct _Array_natural_vectorx3Cfloatx2C4x3E3_0
{
    array<packed_float4, int(3)> data_0;
};

struct Thing_natural_0
{
    _Array_natural_vectorx3Cfloatx2C4x3E3_0 r_0;
    _Array_natural_vectorx3Cfloatx2C4x3E3_0 was_1;
    packed_uint4 of_0;
};

struct Lamp_natural_0
{
    packed_float4 at_0;
    packed_float4 x_1;
    packed_float4 y_1;
    packed_float4 to_0;
    packed_float4 gives_0;
};

struct Point_natural_0
{
    packed_float4 p_1;
    packed_float4 n_2;
};

struct Stuff_natural_0
{
    packed_float4 ink_2;
    packed_float4 kind_0;
    packed_float4 glow_0;
    packed_float4 takes_0;
    packed_float4 maps_0;
};

struct Dot_natural_0
{
    packed_uint2 light_2;
    uint facing_0;
    float far_2;
    uint moved_2;
    uint thing_2;
    uint ink_3;
    float luck_0;
};

struct KernelContext_0
{
    Job_0 constant* job_0;
    metal::raytracing::acceleration_structure<metal::raytracing::instancing> world_0;
    const Thing_natural_0 device* things_0;
    const Lamp_natural_0 device* lamps_1;
    const packed_uint4 device* triangles_0;
    const Point_natural_0 device* points_0;
    const Stuff_natural_0 device* stuffs_0;
    const uint device* pictures_0;
    Dot_natural_0 device* dots_0;
    uint dice_0;
};

float chance_0(KernelContext_0 thread* kernelContext_0)
{
    uint _S2 = pcg_0(kernelContext_0->dice_0);
    kernelContext_0->dice_0 = _S2;
    return float(_S2 >> 8U) / 1.6777216e+07f;
}

struct Hit_0
{
    float t_0;
    uint thing_3;
    uint triangle_0;
    float2 uv_0;
};

Hit_0 Hit_x24init_0(float t_1, uint thing_4, uint triangle_1, float2 uv_1)
{
    thread Hit_0 _S3;
    (&_S3)->t_0 = t_1;
    (&_S3)->thing_3 = thing_4;
    (&_S3)->triangle_0 = triangle_1;
    (&_S3)->uv_0 = uv_1;
    return _S3;
}

struct RayDesc_0
{
    float3 Origin_0;
    float TMin_0;
    float3 Direction_0;
    float TMax_0;
};

bool meets_0(float3 o_0, float3 d_0, float far_3, bool any_0, Hit_0 thread* h_1, KernelContext_0 thread* kernelContext_1)
{
    thread RayDesc_0 r_1;
    (&r_1)->Origin_0 = o_0;
    (&r_1)->Direction_0 = d_0;
    (&r_1)->TMin_0 = 0.0f;
    (&r_1)->TMax_0 = far_3;
    *h_1 = Hit_x24init_0(0.0f, 0U, 0U, float2(0.0f) );
    if(any_0)
    {
        thread raytracing::intersection_query<raytracing::triangle_data, raytracing::instancing> q_0;
        (&q_0)->reset({ (r_1.Origin_0), (r_1.Direction_0), (r_1.TMin_0), (r_1.TMax_0) }, (kernelContext_1->world_0), (255U), _slang_ray_flags_to_intersection_params((5U)));
        bool _S4 = ((&q_0)->next());
        uint _S5 = (_slang_committed_intersection_type_to_uint((&q_0)->get_committed_intersection_type()));
        return _S5 == 1U;
    }
    thread raytracing::intersection_query<raytracing::triangle_data, raytracing::instancing> q_1;
    (&q_1)->reset({ (r_1.Origin_0), (r_1.Direction_0), (r_1.TMin_0), (r_1.TMax_0) }, (kernelContext_1->world_0), (255U), _slang_ray_flags_to_intersection_params((1U)));
    bool _S6 = ((&q_1)->next());
    uint _S7 = (_slang_committed_intersection_type_to_uint((&q_1)->get_committed_intersection_type()));
    if(_S7 != 1U)
    {
        return false;
    }
    float _S8 = ((&q_1)->get_committed_distance());
    h_1->t_0 = _S8;
    uint _S9 = ((&q_1)->get_committed_instance_id());
    h_1->thing_3 = _S9;
    float2 _S10 = ((&q_1)->get_committed_triangle_barycentric_coord());
    h_1->uv_0 = _S10;
    uint _S11 = ((&q_1)->get_committed_primitive_id());
    h_1->triangle_0 = _S11 + (uint4((kernelContext_1->things_0+_S9)->of_0) ).x;
    return true;
}

float3 lamp_0(float3 o_1, float3 d_1, float far_4, float was_2, KernelContext_0 thread* kernelContext_2)
{
    float3 _S12 = float3(int3(int(0)) );
    uint i_0 = 0U;
    float3 got_0 = _S12;
    for(;;)
    {
        if(i_0 < (kernelContext_2->job_0->lamps_0))
        {
        }
        else
        {
            break;
        }
        Lamp_natural_0 l_0 = kernelContext_2->lamps_1[i_0];
        float4 _S13 = float4(l_0.at_0) ;
        if((_S13.w) != 0.0f)
        {
            i_0 = i_0 + 1U;
            continue;
        }
        float3 _S14 = (float4(l_0.to_0) ).xyz;
        float c_0 = - dot(d_1, _S14);
        if(c_0 <= 0.0f)
        {
            i_0 = i_0 + 1U;
            continue;
        }
        float3 _S15 = _S13.xyz;
        float t_2 = dot(o_1 - _S15, _S14) / c_0;
        bool _S16;
        if(t_2 <= 0.0f)
        {
            _S16 = true;
        }
        else
        {
            _S16 = t_2 >= far_4;
        }
        if(_S16)
        {
            i_0 = i_0 + 1U;
            continue;
        }
        float3 q_2 = o_1 + d_1 * float3(t_2)  - _S15;
        float4 _S17 = float4(l_0.x_1) ;
        float3 _S18 = _S17.xyz;
        bool _S19;
        if((abs(dot(q_2, _S18))) > (dot(_S18, _S18)))
        {
            _S19 = true;
        }
        else
        {
            float3 _S20 = (float4(l_0.y_1) ).xyz;
            _S19 = (abs(dot(q_2, _S20))) > (dot(_S20, _S20));
        }
        if(_S19)
        {
            i_0 = i_0 + 1U;
            continue;
        }
        float4 _S21 = float4(l_0.gives_0) ;
        float p_2 = t_2 * t_2 / (c_0 * _S17.w) * _S21.w;
        float _S22 = was_2 * was_2;
        got_0 = got_0 + _S21.xyz * float3((_S22 / (_S22 + p_2 * p_2))) ;
        i_0 = i_0 + 1U;
    }
    return got_0;
}

float3 sky_1(float3 d_2, KernelContext_0 thread* kernelContext_3)
{
    return mix(kernelContext_3->job_0->ground_0.xyz, kernelContext_3->job_0->sky_0.xyz, float3((dot(d_2, kernelContext_3->job_0->up_0.xyz) * 0.5f + 0.5f)) );
}

float4 picture_0(int which_0, float2 uv_2, KernelContext_0 thread* kernelContext_4)
{
    uint k_0 = uint(which_0) * 8U;
    uint _S23 = kernelContext_4->pictures_0[k_0];
    uint w_2 = kernelContext_4->pictures_0[k_0 + 1U];
    uint h_2 = kernelContext_4->pictures_0[k_0 + 2U];
    uint how_0 = kernelContext_4->pictures_0[k_0 + 3U];
    float2 _S24 = uv_2 * float2((as_type<float>((kernelContext_4->pictures_0[k_0 + 4U]))), (as_type<float>((kernelContext_4->pictures_0[k_0 + 5U])))) + float2((as_type<float>((kernelContext_4->pictures_0[k_0 + 6U]))), (as_type<float>((kernelContext_4->pictures_0[k_0 + 7U]))));
    bool _S25 = (how_0 & 2U) != 0U;
    float2 f_0;
    if(_S25)
    {
        f_0 = saturate(_S24);
    }
    else
    {
        f_0 = _S24 - floor(_S24);
    }
    float2 p_3 = f_0 * float2(float(w_2), float(h_2)) - float2(0.5f) ;
    float2 _S26 = floor(p_3);
    float2 f_1 = p_3 - _S26;
    int2 _S27 = int2(_S26);
    if((how_0 & 8U) != 0U)
    {
        f_0 = round(f_1);
    }
    else
    {
        f_0 = f_1;
    }
    float4 _S28 = float4(int4(int(0)) );
    int i_1 = int(0);
    float4 all_0 = _S28;
    for(;;)
    {
        if(i_1 < int(4))
        {
        }
        else
        {
            break;
        }
        int _S29 = i_1 & int(1);
        int _S30 = i_1 >> 1U;
        int2 r_2 = _S27 + int2(_S29, _S30);
        int2 size_0 = int2(int(w_2), int(h_2));
        int2 r_3;
        if(_S25)
        {
            r_3 = clamp(r_2, int2(int(0)) , size_0 - int2(int(1)) );
        }
        else
        {
            int2 _S31 = (r_2 + size_0) % size_0;
            r_3 = _S31;
        }
        uint c_1 = kernelContext_4->pictures_0[_S23 + uint(r_3.y) * w_2 + uint(r_3.x)];
        thread float4 one_0 = float4(float(c_1 & 255U), float((c_1 >> 8U) & 255U), float((c_1 >> 16U) & 255U), float(c_1 >> 24U)) / float4(255.0f) ;
        if((how_0 & 4U) != 0U)
        {
            one_0.w = 1.0f;
        }
        if((how_0 & 1U) != 0U)
        {
            one_0.xyz = select(pow((one_0.xyz + float3(0.054999999701976776f) ) / float3(1.0549999475479126f) , float3(2.4000000953674316f) ), one_0.xyz / float3(12.920000076293945f) , (one_0.xyz) <= (float3(0.040449999272823334f) ));
        }
        float4 _S32 = one_0;
        float _S33;
        if(_S29 != int(0))
        {
            _S33 = f_0.x;
        }
        else
        {
            _S33 = 1.0f - f_0.x;
        }
        float4 _S34 = _S32 * float4(_S33) ;
        float _S35;
        if(_S30 != int(0))
        {
            _S35 = f_0.y;
        }
        else
        {
            _S35 = 1.0f - f_0.y;
        }
        float4 all_1 = all_0 + _S34 * float4(_S35) ;
        i_1 = i_1 + int(1);
        all_0 = all_1;
    }
    return all_0;
}

struct Place_0
{
    float3 p_4;
    float3 flat_0;
    float3 n_3;
    float3 ink_4;
    float3 glow_1;
    float3 takes_1;
    float rough_0;
    float metal_0;
    float through_0;
    float bends_0;
    float opacity_0;
    bool out_0;
    bool unlit_0;
};

float3 turned_0(uint _S36, float3 _S37, KernelContext_0 thread* kernelContext_5)
{
    float4 _S38 = float4((&(kernelContext_5->things_0+_S36)->r_0)->data_0[int(0)]) ;
    float4 _S39 = float4((&(kernelContext_5->things_0+_S36)->r_0)->data_0[int(1)]) ;
    float4 _S40 = float4((&(kernelContext_5->things_0+_S36)->r_0)->data_0[int(2)]) ;
    float3 a_0 = float3(_S38.x, _S39.x, _S40.x);
    float3 b_0 = float3(_S38.y, _S39.y, _S40.y);
    float3 c_2 = float3(_S38.z, _S39.z, _S40.z);
    float3 _S41 = cross(b_0, c_2);
    float3 m_0 = _S41 * float3(_S37.x)  + cross(c_2, a_0) * float3(_S37.y)  + cross(a_0, b_0) * float3(_S37.z) ;
    float3 _S42;
    if((dot(a_0, _S41)) < 0.0f)
    {
        _S42 = - m_0;
    }
    else
    {
        _S42 = m_0;
    }
    return _S42;
}

Place_0 place_0(const Hit_0 thread* h_3, float3 o_2, float3 d_3, KernelContext_0 thread* kernelContext_6)
{
    uint _S43 = h_3->thing_3;
    const Thing_natural_0 device* _S44 = kernelContext_6->things_0+h_3->thing_3;
    uint4 _S45 = uint4(*(kernelContext_6->triangles_0+h_3->triangle_0)) ;
    Point_natural_0 a_1 = kernelContext_6->points_0[_S45.x];
    Point_natural_0 b_1 = kernelContext_6->points_0[_S45.y];
    Point_natural_0 c_3 = kernelContext_6->points_0[_S45.z];
    float3 w_3 = float3(1.0f - h_3->uv_0.x - h_3->uv_0.y, h_3->uv_0);
    thread Place_0 x_2;
    (&x_2)->p_4 = o_2 + d_3 * float3(h_3->t_0) ;
    float4 _S46 = float4(b_1.p_1) ;
    float4 _S47 = float4(a_1.p_1) ;
    float3 _S48 = _S47.xyz;
    float3 _S49 = _S46.xyz - _S48;
    float4 _S50 = float4(c_3.p_1) ;
    float3 _S51 = _S50.xyz - _S48;
    float3 _S52 = turned_0(h_3->thing_3, cross(_S49, _S51), kernelContext_6);
    (&x_2)->flat_0 = normalize(_S52);
    float4 _S53 = float4(a_1.n_2) ;
    float _S54 = w_3.x;
    float4 _S55 = float4(b_1.n_2) ;
    float _S56 = w_3.y;
    float4 _S57 = float4(c_3.n_2) ;
    float _S58 = w_3.z;
    float3 _S59 = turned_0(_S43, _S53.xyz * float3(_S54)  + _S55.xyz * float3(_S56)  + _S57.xyz * float3(_S58) , kernelContext_6);
    (&x_2)->n_3 = normalize(_S59);
    float2 _S60 = float2(_S47.w, _S53.w);
    float2 _S61 = float2(_S46.w, _S55.w);
    float2 _S62 = float2(_S50.w, _S57.w);
    float2 uv_3 = _S60 * float2(_S54)  + _S61 * float2(_S56)  + _S62 * float2(_S58) ;
    Stuff_natural_0 m_1 = kernelContext_6->stuffs_0[(uint4(_S44->of_0) ).z + _S45.w];
    float4 _S63 = float4(m_1.ink_2) ;
    (&x_2)->ink_4 = _S63.xyz;
    (&x_2)->rough_0 = _S63.w;
    float4 _S64 = float4(m_1.kind_0) ;
    (&x_2)->metal_0 = _S64.x;
    (&x_2)->through_0 = _S64.y;
    (&x_2)->bends_0 = _S64.z;
    (&x_2)->opacity_0 = _S64.w;
    float4 _S65 = float4(m_1.glow_0) ;
    (&x_2)->glow_1 = _S65.xyz;
    (&x_2)->unlit_0 = (_S65.w) > 0.0f;
    float4 _S66 = float4(m_1.takes_0) ;
    (&x_2)->takes_1 = _S66.xyz;
    float4 _S67 = float4(m_1.maps_0) ;
    float _S68 = _S67.x;
    if(_S68 >= 0.0f)
    {
        float4 _S69 = picture_0(int(_S68), uv_3, kernelContext_6);
        (&x_2)->ink_4 = (&x_2)->ink_4 * _S69.xyz;
        (&x_2)->opacity_0 = (&x_2)->opacity_0 * _S69.w;
    }
    float _S70 = _S67.y;
    if(_S70 >= 0.0f)
    {
        float4 _S71 = picture_0(int(_S70), uv_3, kernelContext_6);
        (&x_2)->rough_0 = (&x_2)->rough_0 * _S71.y;
        (&x_2)->metal_0 = (&x_2)->metal_0 * _S71.z;
    }
    float _S72 = _S67.w;
    if(_S72 >= 0.0f)
    {
        float4 _S73 = picture_0(int(_S72), uv_3, kernelContext_6);
        (&x_2)->glow_1 = (&x_2)->glow_1 * _S73.xyz;
    }
    float _S74 = _S67.z;
    if(_S74 >= 0.0f)
    {
        float2 g_0 = _S61 - _S60;
        float2 k_1 = _S62 - _S60;
        float _S75 = k_1.y;
        float _S76 = g_0.y;
        float det_0 = g_0.x * _S75 - k_1.x * _S76;
        if((abs(det_0)) > 9.999999960041972e-13f)
        {
            float3 u_0 = (_S49 * float3(_S75)  - _S51 * float3(_S76) ) / float3(det_0) ;
            float3 u_1 = float3(dot((float4((&_S44->r_0)->data_0[int(0)]) ).xyz, u_0), dot((float4((&_S44->r_0)->data_0[int(1)]) ).xyz, u_0), dot((float4((&_S44->r_0)->data_0[int(2)]) ).xyz, u_0));
            float3 u_2 = normalize(u_1 - (&x_2)->n_3 * float3(dot(u_1, (&x_2)->n_3)) );
            float3 _S77 = cross((&x_2)->n_3, u_2);
            float _S78;
            if(det_0 < 0.0f)
            {
                _S78 = -1.0f;
            }
            else
            {
                _S78 = 1.0f;
            }
            float3 v_1 = _S77 * float3(_S78) ;
            float4 _S79 = picture_0(int(_S74), uv_3, kernelContext_6);
            float3 q_3 = _S79.xyz * float3(2.0f)  - float3(1.0f) ;
            (&x_2)->n_3 = normalize(u_2 * float3(q_3.x)  + v_1 * float3(q_3.y)  + (&x_2)->n_3 * float3(q_3.z) );
        }
    }
    bool _S80 = (dot((&x_2)->flat_0, d_3)) > 0.0f;
    (&x_2)->out_0 = _S80;
    if(_S80)
    {
        (&x_2)->flat_0 = - (&x_2)->flat_0;
        (&x_2)->n_3 = - (&x_2)->n_3;
        bool _S81;
        if((_S66.w) == 0.0f)
        {
            _S81 = ((&x_2)->through_0) == 0.0f;
        }
        else
        {
            _S81 = false;
        }
        if(_S81)
        {
            (&x_2)->opacity_0 = 0.0f;
        }
    }
    float k_2 = dot((&x_2)->n_3, - d_3);
    if(k_2 < 0.0010000000474974513f)
    {
        (&x_2)->n_3 = normalize((&x_2)->n_3 - d_3 * float3((0.0010000000474974513f - k_2)) );
    }
    (&x_2)->rough_0 = clamp((&x_2)->rough_0, 0.029999999329447746f, 1.0f);
    return x_2;
}

float2 seen_0(const Eye_0 constant* c_4, float3 p_5)
{
    float3 v_2 = p_5 - c_4->p_0.xyz;
    float z_1 = - dot(v_2, c_4->z_0.xyz);
    return float2(dot(v_2, c_4->x_0.xyz) / (z_1 * c_4->x_0.w), - dot(v_2, c_4->y_0.xyz) / (z_1 * c_4->y_0.w));
}

void across_0(float3 n_4, float3 thread* a_2, float3 thread* b_2)
{
    float _S82 = n_4.z;
    float s_1;
    if(_S82 >= 0.0f)
    {
        s_1 = 1.0f;
    }
    else
    {
        s_1 = -1.0f;
    }
    float k_3 = -1.0f / (s_1 + _S82);
    float _S83 = n_4.x;
    float _S84 = n_4.y;
    float m_2 = _S83 * _S84 * k_3;
    *a_2 = float3(1.0f + s_1 * _S83 * _S83 * k_3, s_1 * m_2, - s_1 * _S83);
    *b_2 = float3(m_2, s_1 + _S84 * _S84 * k_3, - _S84);
    return;
}

float3 facet_0(float3 n_5, float a_3, float3 v_3, KernelContext_0 thread* kernelContext_7)
{
    thread float3 t_3;
    thread float3 b_3;
    across_0(n_5, &t_3, &b_3);
    float3 w_4 = normalize(float3(a_3 * dot(v_3, t_3), a_3 * dot(v_3, b_3), dot(v_3, n_5)));
    float _S85 = chance_0(kernelContext_7);
    float turn_0 = _S85 * 2.0f * 3.1415927410125732f;
    float _S86 = chance_0(kernelContext_7);
    float _S87 = w_4.z;
    float z_2 = (1.0f - _S86) * (1.0f + _S87) - _S87;
    float r_4 = sqrt(saturate(1.0f - z_2 * z_2));
    float3 c_5 = float3(r_4 * cos(turn_0), r_4 * sin(turn_0), z_2) + w_4;
    float3 h_4 = normalize(float3(a_3 * c_5.x, a_3 * c_5.y, max(9.99999997475242708e-07f, c_5.z)));
    return normalize(t_3 * float3(h_4.x)  + b_3 * float3(h_4.y)  + n_5 * float3(h_4.z) );
}

float spread_0(float nh_0, float a_4)
{
    float a2_0 = a_4 * a_4;
    float x_3 = nh_0 * nh_0 * (a2_0 - 1.0f) + 1.0f;
    return a2_0 / max(3.1415927410125732f * x_3 * x_3, 9.999999960041972e-13f);
}

float hidden_0(float nv_0, float a_5)
{
    float _S88 = a_5 * a_5;
    return 2.0f * nv_0 / max(nv_0 + sqrt(_S88 + (1.0f - _S88) * nv_0 * nv_0), 9.99999971718068537e-10f);
}

float3 shine_0(const Place_0 thread* x_4)
{
    return mix(float3(0.039999999105930328f) , x_4->ink_4, float3(x_4->metal_0) );
}

float3 edge_0(float3 f0_0, float c_6)
{
    return f0_0 + (float3(1.0f)  - f0_0) * float3(pow(saturate(1.0f - c_6), 5.0f)) ;
}

float shiny_0(const Place_0 thread* x_5, float3 v_4)
{
    float3 _S89 = shine_0(x_5);
    float3 _S90 = float3(0.33000001311302185f) ;
    float a_6 = dot(edge_0(_S89, dot(x_5->n_3, v_4)), _S90);
    return clamp(a_6 / max(a_6 + dot(x_5->ink_4 * float3((1.0f - x_5->metal_0)) , _S90), 9.9999997473787516e-05f), 0.15000000596046448f, 1.0f);
}

float4 sends_0(const Place_0 thread* x_6, float3 v_5, float3 l_1)
{
    float3 _S91 = x_6->n_3;
    float nl_0 = dot(x_6->n_3, l_1);
    float nv_1 = dot(x_6->n_3, v_5);
    bool _S92;
    if(nl_0 <= 0.0f)
    {
        _S92 = true;
    }
    else
    {
        _S92 = nv_1 <= 0.0f;
    }
    if(_S92)
    {
        _S92 = true;
    }
    else
    {
        _S92 = (dot(x_6->flat_0, l_1)) <= 0.0f;
    }
    if(_S92)
    {
        return float4(int4(int(0)) );
    }
    float a_7 = x_6->rough_0 * x_6->rough_0;
    float3 h_5 = normalize(v_5 + l_1);
    float d_4 = spread_0(saturate(dot(_S91, h_5)), a_7);
    float g_1 = hidden_0(nv_1, a_7);
    float _S93 = shiny_0(x_6, v_5);
    float3 _S94 = shine_0(x_6);
    float3 f_2 = edge_0(_S94, dot(v_5, h_5));
    float _S95 = 4.0f * nv_1;
    return float4(f_2 * float3((d_4 * g_1 * hidden_0(nl_0, a_7) / _S95))  + (float3(1.0f)  - f_2) * x_6->ink_4 * float3((1.0f - x_6->metal_0))  * float3(nl_0)  / float3(3.1415927410125732f) , _S93 * d_4 * g_1 / _S95 + (1.0f - _S93) * nl_0 / 3.1415927410125732f);
}

float3 passes_0(float3 o_3, float3 d_5, float far_5, KernelContext_0 thread* kernelContext_8)
{
    thread Hit_0 h_6;
    int i_2;
    if((kernelContext_8->job_0->ground_0.w) == 0.0f)
    {
        bool _S96 = meets_0(o_3, d_5, far_5, true, &h_6, kernelContext_8);
        if(_S96)
        {
            i_2 = int(0);
        }
        else
        {
            i_2 = int(1);
        }
        return float3(int3(i_2) );
    }
    float3 _S97 = float3(int3(int(1)) );
    float3 _S98 = o_3;
    i_2 = int(0);
    float _S99 = far_5;
    float3 left_0 = _S97;
    for(;;)
    {
        if(i_2 < int(12))
        {
        }
        else
        {
            break;
        }
        bool _S100 = meets_0(_S98, d_5, _S99, false, &h_6, kernelContext_8);
        if(!_S100)
        {
            return left_0;
        }
        thread Hit_0 _S101 = h_6;
        Place_0 _S102 = place_0(&_S101, _S98, d_5, kernelContext_8);
        float3 _S103 = float3(1.0f) ;
        float3 _S104;
        if(_S102.out_0)
        {
            _S104 = exp(- _S102.takes_1 * float3((&h_6)->t_0) );
        }
        else
        {
            _S104 = _S102.ink_4;
        }
        float3 left_1 = left_0 * mix(_S103, float3(_S102.through_0)  * _S104, float3(_S102.opacity_0) );
        if((max(left_1.x, max(left_1.y, left_1.z))) < 0.0010000000474974513f)
        {
            return float3(int3(int(0)) );
        }
        float _S105 = max(9.9999997473787516e-05f, (&h_6)->t_0 * 9.9999997473787516e-06f);
        float3 _S106 = _S102.p_4 + d_5 * float3(_S105) ;
        float _S107 = _S99 - ((&h_6)->t_0 + _S105);
        int _S108 = i_2 + int(1);
        _S98 = _S106;
        i_2 = _S108;
        _S99 = _S107;
        left_0 = left_1;
    }
    return float3(int3(int(0)) );
}

float3 lit_0(const Place_0 thread* x_7, float3 v_6, float3 from_0, KernelContext_0 thread* kernelContext_9)
{
    bool _S109;
    if((kernelContext_9->job_0->lamps_0) == 0U)
    {
        return float3(int3(int(0)) );
    }
    float _S110 = chance_0(kernelContext_9);
    uint k_4 = 0U;
    float u_3 = _S110;
    for(;;)
    {
        uint _S111 = k_4 + 1U;
        if(_S111 < (kernelContext_9->job_0->lamps_0))
        {
            _S109 = u_3 >= ((float4(kernelContext_9->lamps_1[k_4].gives_0) ).w);
        }
        else
        {
            _S109 = false;
        }
        if(_S109)
        {
        }
        else
        {
            break;
        }
        float u_4 = u_3 - (float4(kernelContext_9->lamps_1[k_4].gives_0) ).w;
        k_4 = _S111;
        u_3 = u_4;
    }
    Lamp_natural_0 e_0 = kernelContext_9->lamps_1[k_4];
    float4 _S112 = float4(e_0.gives_0) ;
    float p_6 = _S112.w;
    float3 gives_1 = _S112.xyz;
    float4 _S113 = float4(e_0.at_0) ;
    float _S114 = _S113.w;
    bool flat_1 = _S114 == 0.0f;
    float _S115 = chance_0(kernelContext_9);
    float r_5 = sqrt(_S115);
    float _S116 = chance_0(kernelContext_9);
    float turn_1 = _S116 * 2.0f * 3.1415927410125732f;
    float far_6;
    float p_7;
    float3 l_2;
    float3 gives_2;
    if(_S114 == 2.0f)
    {
        float3 _S117 = (float4(e_0.to_0) ).xyz;
        thread float3 a_8;
        thread float3 b_4;
        across_0(_S117, &a_8, &b_4);
        float3 _S118 = normalize(- _S117 + (a_8 * float3(cos(turn_1))  + b_4 * float3(sin(turn_1)) ) * float3(r_5)  * float3((float4(e_0.x_1) ).w) );
        far_6 = 1.0e+09f;
        l_2 = _S118;
        gives_2 = gives_1;
        p_7 = p_6;
    }
    else
    {
        float3 at_1 = _S113.xyz;
        if(flat_1)
        {
            float3 _S119 = (float4(e_0.x_1) ).xyz;
            float _S120 = chance_0(kernelContext_9);
            float3 _S121 = _S119 * float3((2.0f * _S120 - 1.0f)) ;
            float3 _S122 = (float4(e_0.y_1) ).xyz;
            float _S123 = chance_0(kernelContext_9);
            l_2 = at_1 + (_S121 + _S122 * float3((2.0f * _S123 - 1.0f)) );
        }
        else
        {
            l_2 = at_1;
        }
        float3 l_3 = l_2 - x_7->p_4;
        float far_7 = length(l_3);
        float3 l_4 = l_3 / float3(far_7) ;
        float c_7 = - dot(l_4, (float4(e_0.to_0) ).xyz);
        if(flat_1)
        {
            if(c_7 <= 0.0f)
            {
                return float3(int3(int(0)) );
            }
            float p_8 = p_6 * (far_7 * far_7 / (c_7 * (float4(e_0.x_1) ).w));
            gives_2 = gives_1;
            far_6 = p_8;
        }
        else
        {
            float4 _S124 = float4(e_0.x_1) ;
            float3 gives_3 = gives_1 * float3(pow(max(far_7, 0.0099999997764825821f), - _S124.x)) ;
            float _S125 = _S124.y;
            if(_S125 > 0.0f)
            {
                float k_5 = saturate(1.0f - pow(far_7 / _S125, 4.0f));
                gives_2 = gives_3 * float3((k_5 * k_5)) ;
            }
            else
            {
                gives_2 = gives_3;
            }
            if(_S114 == 3.0f)
            {
                float4 _S126 = float4(e_0.y_1) ;
                gives_2 = gives_2 * float3(smoothstep(_S126.x, _S126.y, c_7)) ;
            }
            far_6 = p_6;
        }
        float _S127 = far_6;
        far_6 = far_7;
        l_2 = l_4;
        p_7 = _S127;
    }
    float4 _S128 = sends_0(x_7, v_6, l_2);
    float3 _S129 = _S128.xyz;
    if(all(_S129 <= (float3(9.99999993922529029e-09f) )))
    {
        _S109 = true;
    }
    else
    {
        _S109 = all(gives_2 <= (float3(0.0f) ));
    }
    if(_S109)
    {
        return float3(int3(int(0)) );
    }
    float share_0;
    if(flat_1)
    {
        float _S130 = _S128.w;
        share_0 = p_7 / (p_7 * p_7 + _S130 * _S130);
    }
    else
    {
        share_0 = 1.0f / p_7;
    }
    float3 _S131 = _S129 * gives_2 * float3(share_0) ;
    float3 _S132 = passes_0(from_0, l_2, far_6 * 0.99989998340606689f, kernelContext_9);
    return _S131 * _S132;
}

float3 bounce_0(const Place_0 thread* x_8, float3 v_7, KernelContext_0 thread* kernelContext_10)
{
    float _S133 = chance_0(kernelContext_10);
    float _S134 = shiny_0(x_8, v_7);
    if(_S133 < _S134)
    {
        float3 _S135 = - v_7;
        float3 _S136 = facet_0(x_8->n_3, x_8->rough_0 * x_8->rough_0, v_7, kernelContext_10);
        return reflect(_S135, _S136);
    }
    float3 _S137 = x_8->n_3;
    thread float3 t_4;
    thread float3 b_5;
    across_0(x_8->n_3, &t_4, &b_5);
    float _S138 = chance_0(kernelContext_10);
    float _S139 = chance_0(kernelContext_10);
    float turn_2 = _S139 * 2.0f * 3.1415927410125732f;
    float r_6 = sqrt(_S138);
    return normalize(t_4 * float3((r_6 * cos(turn_2)))  + b_5 * float3((r_6 * sin(turn_2)))  + _S137 * float3(sqrt(1.0f - _S138)) );
}

Seen_0 path_0(float3 o_4, float3 d_6, KernelContext_0 thread* kernelContext_11)
{
    float3 _S140 = float3(0.0f) ;
    thread Seen_0 s_2 = Seen_x24init_0(_S140, _S140, _S140, 0.0f, 0U, float2(0.0f) );
    float3 _S141 = float3(int3(int(1)) );
    (&s_2)->ink_0 = _S141;
    (&s_2)->thing_0 = 4294967295U;
    (&s_2)->n_0 = - d_6;
    float3 _S142 = float3(int3(int(0)) );
    float3 _S143 = o_4;
    float3 _S144 = d_6;
    float was_3 = -1.0f;
    bool looked_0 = false;
    uint i_3 = 0U;
    uint turns_0 = 0U;
    float3 left_2 = _S141;
    float3 light_3 = _S142;
    for(;;)
    {
        bool _S145;
        if(i_3 < (kernelContext_11->job_0->bounces_0 + 24U))
        {
            _S145 = turns_0 < (kernelContext_11->job_0->bounces_0);
        }
        else
        {
            _S145 = false;
        }
        if(_S145)
        {
        }
        else
        {
            break;
        }
        thread Hit_0 h_7;
        bool _S146 = meets_0(_S143, _S144, 1.0e+09f, false, &h_7, kernelContext_11);
        float3 light_4;
        float was_4;
        if(was_3 > 0.0f)
        {
            if(_S146)
            {
                was_4 = (&h_7)->t_0;
            }
            else
            {
                was_4 = 1.0e+09f;
            }
            float3 _S147 = lamp_0(_S143, _S144, was_4, was_3, kernelContext_11);
            light_4 = light_3 + left_2 * _S147;
        }
        else
        {
            light_4 = light_3;
        }
        if(!_S146)
        {
            if(looked_0)
            {
                float3 _S148 = sky_1(_S144, kernelContext_11);
                light_3 = light_4 + left_2 * _S148;
            }
            else
            {
                light_3 = light_4;
            }
            break;
        }
        thread Hit_0 _S149 = h_7;
        Place_0 _S150 = place_0(&_S149, _S143, _S144, kernelContext_11);
        float on_0 = max(9.9999997473787516e-05f, (&h_7)->t_0 * 9.9999997473787516e-06f) + 9.99999997475242708e-07f * length(_S150.p_4);
        bool _S151;
        if(((&s_2)->thing_0) == 4294967295U)
        {
            _S151 = (_S150.opacity_0) > 0.10000000149011612f;
        }
        else
        {
            _S151 = false;
        }
        if(_S151)
        {
            (&s_2)->far_0 = distance(_S150.p_4, (&kernelContext_11->job_0->now_0)->p_0.xyz);
            (&s_2)->n_0 = _S150.n_3;
            (&s_2)->thing_0 = (&h_7)->thing_3;
            uint4 _S152 = uint4(*(kernelContext_11->triangles_0+(&h_7)->triangle_0)) ;
            float3 w_5 = float3(1.0f - (&h_7)->uv_0.x - (&h_7)->uv_0.y, (&h_7)->uv_0);
            float4 p_9 = float4((float4(kernelContext_11->points_0[_S152.x].p_1) ).xyz * float3(w_5.x)  + (float4(kernelContext_11->points_0[_S152.y].p_1) ).xyz * float3(w_5.y)  + (float4(kernelContext_11->points_0[_S152.z].p_1) ).xyz * float3(w_5.z) , 1.0f);
            float2 _S153 = seen_0(&kernelContext_11->job_0->was_0, float3(dot(float4((&(kernelContext_11->things_0+(&h_7)->thing_3)->was_1)->data_0[int(0)]) , p_9), dot(float4((&(kernelContext_11->things_0+(&h_7)->thing_3)->was_1)->data_0[int(1)]) , p_9), dot(float4((&(kernelContext_11->things_0+(&h_7)->thing_3)->was_1)->data_0[int(2)]) , p_9)));
            float2 _S154 = seen_0(&kernelContext_11->job_0->now_0, _S150.p_4);
            (&s_2)->moved_0 = (_S153 - _S154) * float2(0.5f) ;
        }
        float _S155 = chance_0(kernelContext_11);
        float3 left_3;
        if(_S155 >= (_S150.opacity_0))
        {
            _S143 = _S150.p_4 + _S144 * float3(on_0) ;
            left_3 = left_2;
            light_3 = light_4;
            i_3 = i_3 + 1U;
            left_2 = left_3;
            continue;
        }
        float3 left_4;
        bool looked_1;
        if(!looked_0)
        {
            if(_S150.unlit_0)
            {
                looked_1 = true;
            }
            else
            {
                looked_1 = (_S150.through_0) > 0.0f;
            }
            if(looked_1)
            {
                left_4 = _S141;
            }
            else
            {
                left_4 = max(mix(_S150.ink_4, _S141, float3(0.039999999105930328f) ), float3(0.019999999552965164f) );
            }
            (&s_2)->ink_0 = left_4;
            looked_1 = true;
        }
        else
        {
            looked_1 = looked_0;
        }
        float3 light_5 = light_4 + left_2 * _S150.glow_1;
        if(_S150.unlit_0)
        {
            float3 light_6 = light_5 + left_2 * _S150.ink_4;
            looked_0 = looked_1;
            light_3 = light_6;
            break;
        }
        float3 v_8 = - _S144;
        bool _S156;
        if((_S150.through_0) > 0.0f)
        {
            float _S157 = chance_0(kernelContext_11);
            _S156 = _S157 < (_S150.through_0);
        }
        else
        {
            _S156 = false;
        }
        float3 n_6;
        float3 light_7;
        float3 left_5;
        uint turns_1;
        if(_S156)
        {
            if(_S150.out_0)
            {
                left_4 = left_2 * exp(- _S150.takes_1 * float3((&h_7)->t_0) );
            }
            else
            {
                left_4 = left_2;
            }
            if((_S150.rough_0) > 0.039999999105930328f)
            {
                float3 _S158 = facet_0(_S150.n_3, _S150.rough_0 * _S150.rough_0, v_8, kernelContext_11);
                n_6 = _S158;
            }
            else
            {
                n_6 = _S150.n_3;
            }
            if(_S150.out_0)
            {
                was_4 = _S150.bends_0;
            }
            else
            {
                was_4 = 1.0f / _S150.bends_0;
            }
            float _S159 = max(dot(n_6, v_8), 9.9999997473787516e-05f);
            float in2_0 = 1.0f - was_4 * was_4 * (1.0f - _S159 * _S159);
            float f_3;
            if(in2_0 > 0.0f)
            {
                float z_3 = sqrt(in2_0);
                float _S160 = was_4 * _S159;
                float a_9 = (_S160 - z_3) / (_S160 + z_3);
                float _S161 = was_4 * z_3;
                float b_6 = (_S159 - _S161) / (_S159 + _S161);
                f_3 = 0.5f * (a_9 * a_9 + b_6 * b_6);
            }
            else
            {
                f_3 = 1.0f;
            }
            float _S162 = chance_0(kernelContext_11);
            if(_S162 < f_3)
            {
                float3 _S163 = reflect(_S144, n_6);
                left_3 = _S150.p_4 + _S150.flat_0 * float3(on_0) ;
                light_7 = _S163;
                left_5 = left_4;
            }
            else
            {
                float3 _S164 = normalize(_S144 * float3(was_4)  + n_6 * float3((was_4 * _S159 - sqrt(in2_0))) );
                float3 _S165 = _S150.p_4 - _S150.flat_0 * float3(on_0) ;
                if(!_S150.out_0)
                {
                    left_3 = left_4 * _S150.ink_4;
                }
                else
                {
                    left_3 = left_4;
                }
                float3 _S166 = left_3;
                left_3 = _S165;
                light_7 = _S164;
                left_5 = _S166;
            }
            left_4 = left_3;
            n_6 = light_7;
            was_4 = 1.0e+06f;
            left_3 = left_5;
            turns_1 = turns_0;
            light_7 = light_5;
        }
        else
        {
            float3 _S167 = _S150.p_4 + _S150.flat_0 * float3(on_0) ;
            thread Place_0 _S168 = _S150;
            float3 _S169 = lit_0(&_S168, v_8, _S167, kernelContext_11);
            float3 light_8 = light_5 + left_2 * _S169;
            thread Place_0 _S170 = _S150;
            float3 _S171 = bounce_0(&_S170, v_8, kernelContext_11);
            thread Place_0 _S172 = _S150;
            float4 _S173 = sends_0(&_S172, v_8, _S171);
            float _S174 = _S173.w;
            if(_S174 <= 0.0f)
            {
                looked_0 = looked_1;
                light_3 = light_8;
                break;
            }
            float3 left_6 = left_2 * (_S173.xyz / float3(_S174) );
            uint _S175 = turns_0 + 1U;
            left_4 = _S167;
            n_6 = _S171;
            was_4 = _S174;
            left_3 = left_6;
            turns_1 = _S175;
            light_7 = light_8;
        }
        if(i_3 > 2U)
        {
            float _S176 = min(max(left_3.x, max(left_3.y, left_3.z)), 0.94999998807907104f);
            float _S177 = chance_0(kernelContext_11);
            if(_S177 >= _S176)
            {
                looked_0 = looked_1;
                light_3 = light_7;
                break;
            }
            left_5 = left_3 / float3(_S176) ;
        }
        else
        {
            left_5 = left_3;
        }
        _S143 = left_4;
        _S144 = n_6;
        was_3 = was_4;
        looked_0 = looked_1;
        turns_0 = turns_1;
        left_3 = left_5;
        light_3 = light_7;
        i_3 = i_3 + 1U;
        left_2 = left_3;
    }
    (&s_2)->light_0 = light_3;
    if(!looked_0)
    {
        (&s_2)->thing_0 = 4294967295U;
    }
    return s_2;
}

float bright_0(float3 c_8)
{
    return dot(c_8, float3(0.30000001192092896f, 0.60000002384185791f, 0.10000000149011612f));
}

struct Dot_0
{
    uint2 light_2;
    uint facing_0;
    float far_2;
    uint moved_2;
    uint thing_2;
    uint ink_3;
    float luck_0;
};

Dot_0 Dot_x24init_0(uint2 light_9, uint facing_1, float far_8, uint moved_3, uint thing_5, uint ink_5, float luck_1)
{
    thread Dot_0 _S178;
    (&_S178)->light_2 = light_9;
    (&_S178)->facing_0 = facing_1;
    (&_S178)->far_2 = far_8;
    (&_S178)->moved_2 = moved_3;
    (&_S178)->thing_2 = thing_5;
    (&_S178)->ink_3 = ink_5;
    (&_S178)->luck_0 = luck_1;
    return _S178;
}

uint2 packed_0(float4 c_9)
{
    uint4 h_8 = f32tof16_1(c_9);
    return uint2((h_8.x) | ((h_8.y) << 16U), (h_8.z) | ((h_8.w) << 16U));
}

uint facing_2(float3 n_7)
{
    float3 _S179 = n_7 / float3((abs(n_7.x) + abs(n_7.y) + abs(n_7.z))) ;
    float _S180;
    if((_S179.x) >= 0.0f)
    {
        _S180 = 1.0f;
    }
    else
    {
        _S180 = -1.0f;
    }
    float _S181;
    if((_S179.y) >= 0.0f)
    {
        _S181 = 1.0f;
    }
    else
    {
        _S181 = -1.0f;
    }
    float2 s_3 = float2(_S180, _S181);
    float2 p_10;
    if((_S179.z) >= 0.0f)
    {
        p_10 = _S179.xy;
    }
    else
    {
        p_10 = (float2(1.0f)  - abs(_S179.yx)) * s_3;
    }
    float2 _S182 = float2(0.5f) ;
    uint2 _S183 = uint2(round((p_10 * _S182 + _S182) * float2(65535.0f) ));
    return (_S183.x) | ((_S183.y) << 16U);
}

uint coloured_0(float4 c_10)
{
    uint4 _S184 = uint4(round(sqrt(saturate(c_10)) * float4(255.0f) ));
    return (((_S184.x) | ((_S184.y) << 8U)) | ((_S184.z) << 16U)) | ((_S184.w) << 24U);
}

[[kernel]] void trace(uint3 part_0 [[thread_position_in_grid]], Job_0 constant* job_1 [[buffer(0)]], metal::raytracing::acceleration_structure<metal::raytracing::instancing> world_1 [[buffer(1)]], const Thing_natural_0 device* things_1 [[buffer(4)]], const Lamp_natural_0 device* lamps_2 [[buffer(6)]], const packed_uint4 device* triangles_1 [[buffer(3)]], const Point_natural_0 device* points_1 [[buffer(2)]], const Stuff_natural_0 device* stuffs_1 [[buffer(5)]], const uint device* pictures_1 [[buffer(7)]], Dot_natural_0 device* dots_1 [[buffer(8)]])
{
    float square_0;
    thread KernelContext_0 kernelContext_12;
    (&kernelContext_12)->job_0 = job_1;
    (&kernelContext_12)->world_0 = world_1;
    (&kernelContext_12)->things_0 = things_1;
    (&kernelContext_12)->lamps_1 = lamps_2;
    (&kernelContext_12)->triangles_0 = triangles_1;
    (&kernelContext_12)->points_0 = points_1;
    (&kernelContext_12)->stuffs_0 = stuffs_1;
    (&kernelContext_12)->pictures_0 = pictures_1;
    (&kernelContext_12)->dots_0 = dots_1;
    uint3 id_0 = part_0 + uint3(0U, job_1->step_0, 0U);
    uint _S185 = id_0.x;
    bool _S186;
    if(_S185 >= (job_1->w_1))
    {
        _S186 = true;
    }
    else
    {
        _S186 = (id_0.y) >= ((&kernelContext_12)->job_0->h_0);
    }
    if(_S186)
    {
        return;
    }
    uint _S187 = id_0.y;
    (&kernelContext_12)->dice_0 = pcg_0(_S187 * job_1->w_1 + _S185 + pcg_0((&kernelContext_12)->job_0->seed_0 * 9781U + 1U));
    float3 _S188 = float3(int3(int(0)) );
    float3 _S189 = float3(0.0f) ;
    thread Seen_0 first_1 = Seen_x24init_0(_S189, _S189, _S189, 0.0f, 0U, float2(0.0f) );
    (&first_1)->thing_0 = 4294967295U;
    (&first_1)->n_0 = (&(&kernelContext_12)->job_0->now_0)->z_0.xyz;
    uint i_4 = 0U;
    float there_0 = 0.0f;
    float3 ink_6 = _S188;
    float3 light_10 = _S188;
    float square_1 = 0.0f;
    for(;;)
    {
        if(i_4 < ((&kernelContext_12)->job_0->paths_0))
        {
        }
        else
        {
            break;
        }
        float2 within_0;
        if(((&kernelContext_12)->job_0->paths_0) == 1U)
        {
            float _S190 = chance_0(&kernelContext_12);
            float _S191 = chance_0(&kernelContext_12);
            within_0 = float2(_S190, _S191);
        }
        else
        {
            within_0 = fract(float2(0.5f)  + float2(float(i_4))  * float2(0.75487768650054932f, 0.56984031200408936f));
        }
        float2 q_4 = (float2(id_0.xy) + within_0) / float2(float(job_1->w_1), float((&kernelContext_12)->job_0->h_0)) * float2(2.0f)  - float2(1.0f) ;
        Seen_0 _S192 = path_0((&kernelContext_12)->job_0->now_0.p_0.xyz, normalize((&kernelContext_12)->job_0->now_0.x_0.xyz * float3((q_4.x * (&kernelContext_12)->job_0->now_0.x_0.w))  - (&kernelContext_12)->job_0->now_0.y_0.xyz * float3((q_4.y * (&kernelContext_12)->job_0->now_0.y_0.w))  - (&kernelContext_12)->job_0->now_0.z_0.xyz), &kernelContext_12);
        if((_S192.thing_0) == 4294967295U)
        {
            i_4 = i_4 + 1U;
            continue;
        }
        if(there_0 == 0.0f)
        {
            first_1 = _S192;
        }
        float _S193 = there_0 + 1.0f;
        float3 ink_7 = ink_6 + _S192.ink_0;
        float3 light_11;
        if(all(isfinite(_S192.light_0)))
        {
            float3 _S194 = min(_S192.light_0, float3(24.0f)  * _S192.ink_0);
            float _S195 = bright_0(_S194);
            float square_2 = square_1 + _S195 * _S195;
            light_11 = light_10 + _S194;
            square_0 = square_2;
        }
        else
        {
            light_11 = light_10;
            square_0 = square_1;
        }
        there_0 = _S193;
        ink_6 = ink_7;
        light_10 = light_11;
        square_1 = square_0;
        i_4 = i_4 + 1U;
    }
    float k_6 = 1.0f / max(there_0, 1.0f);
    thread Dot_0 x_9 = Dot_x24init_0(uint2(0U) , 0U, 0.0f, 0U, 0U, 0U, 0.0f);
    float3 _S196 = float3(k_6) ;
    float3 _S197 = max(ink_6 * _S196, float3(0.019999999552965164f) );
    (&x_9)->light_2 = packed_0(float4(light_10 * _S196 / _S197, 1.0f));
    (&x_9)->facing_0 = facing_2((&first_1)->n_0);
    if(there_0 > 0.0f)
    {
        square_0 = (&first_1)->far_0;
    }
    else
    {
        square_0 = 1.0e+09f;
    }
    (&x_9)->far_2 = square_0;
    uint2 m_3 = f32tof16_0((&first_1)->moved_0);
    (&x_9)->moved_2 = (m_3.x) | ((m_3.y) << 16U);
    (&x_9)->thing_2 = (&first_1)->thing_0;
    (&x_9)->ink_3 = coloured_0(float4(_S197, there_0 / float((&kernelContext_12)->job_0->paths_0)));
    float mean_0 = bright_0(light_10) * k_6;
    float _S198 = bright_0(_S197);
    (&x_9)->luck_0 = max(square_1 * k_6 - mean_0 * mean_0, 0.0f) * k_6 / max(_S198 * _S198, 9.9999997473787516e-05f);
    Dot_natural_0 device* _S199 = (&kernelContext_12)->dots_0+(_S187 * job_1->w_1 + _S185);
    _S199->light_2 = packed_uint2(x_9.light_2) ;
    _S199->facing_0 = x_9.facing_0;
    _S199->far_2 = x_9.far_2;
    _S199->moved_2 = x_9.moved_2;
    _S199->thing_2 = x_9.thing_2;
    _S199->ink_3 = x_9.ink_3;
    _S199->luck_0 = x_9.luck_0;
    return;
}

